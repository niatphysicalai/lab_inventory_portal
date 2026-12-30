/**
 * Security audit S1 (real PostgreSQL, `npm run test:db`): the application can run as the restricted role
 * `lab_portal_app`, and that role cannot edit, delete or truncate history or evidence, nor disable or drop the
 * triggers that protect them. Needs TEST_DATABASE_URL (a throwaway database whose name contains "test") whose user
 * may create roles and SET ROLE. Skipped otherwise. The role's password is never changed.
 */
import { studentIssuesService } from '@/server/services/overview/student-issues-service';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AuthContext } from '@/contracts/auth/context';
import { ROLE_PERMISSIONS } from '@/contracts/auth/permissions';
import * as schema from '@/server/db/schema';
import { activeCentralManager } from './shared-cm';
import { createSession, resolveSession } from '@/server/auth/session';
import { allocationsRepository } from '@/server/repositories';
import { shipmentsService, stockService, type ServiceDeps } from '@/server/services';

const url = process.env.TEST_DATABASE_URL;
const safe = !!url && /test/i.test(new URL(url).pathname);

describe.skipIf(!safe)('real PostgreSQL: the application runs as a restricted role', () => {
  let owner: Pool;
  let app: Pool;
  let deps: ServiceDeps;
  let cm: AuthContext;
  let la: AuthContext;
  let labId: string;

  beforeAll(async () => {
    owner = new Pool({ connectionString: url, max: 2 });
    await migrate(drizzle(owner), { migrationsFolder: 'db/migrations' });
    // Create the role only if missing; never touch its password (the role is shared across the server).
    await owner.query(`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lab_portal_app') THEN
        CREATE ROLE lab_portal_app NOLOGIN;
      END IF; END $$;`);
    await owner.query(readFileSync('db/roles/restricted-app-role.sql', 'utf8'));
    // Every app connection acts with exactly the role's privileges (SET ROLE), as if it had logged in as it.
    app = new Pool({ connectionString: url, max: 4 });
    app.on('connect', (client) => {
      void client.query('SET ROLE lab_portal_app');
    });

    const db = drizzle(owner, { schema });
    const tag = randomUUID().slice(0, 8);
    const cmRow = await activeCentralManager(db);
    const [laRow] = await db
      .insert(schema.users)
      .values({ role: 'LAB_ASSOCIATE', name: 'Role LA', email: `la-r-${tag}@example.org` })
      .returning();
    const [lab] = await db
      .insert(schema.labs)
      .values({
        name: `Role lab ${tag}`,
        location: 'X',
        collegeKey: `ROLE-${tag}`,
        collegeName: 'R',
        labAssociateId: laRow!.id,
      })
      .returning();
    labId = lab!.id;
    const ctx = (
      id: string,
      role: 'CENTRAL_MANAGER' | 'LAB_ASSOCIATE',
      scope: AuthContext['labScope'],
    ): AuthContext => ({
      userId: id,
      role,
      name: role,
      sessionId: 'x',
      labScope: scope,
      permissions: new Set(ROLE_PERMISSIONS[role]),
      requestId: randomUUID(),
    });
    cm = ctx(cmRow!.id, 'CENTRAL_MANAGER', { kind: 'ALL' });
    la = ctx(laRow!.id, 'LAB_ASSOCIATE', { kind: 'LABS', labIds: [labId] });
    deps = { db: drizzle(app, { schema }) };
  }, 120_000);

  afterAll(async () => {
    await app?.end();
    await owner?.end();
  });

  it('enforces write-only reports and private review history under the restricted login', async () => {
    const session = async (actor: AuthContext) => ({
      ...actor,
      sessionId: (
        await createSession(deps.db, actor.userId, new Date(), { idleHours: 12, absoluteDays: 7 })
      ).idHash,
    });
    const reporter = await session(la),
      reviewer = await session(cm);
    const [inst] = await deps.db
      .insert(schema.users)
      .values({ role: 'INSTRUCTOR', name: 'Report tester', email: randomUUID() + '@example.org' })
      .returning();
    const instructor = await session({
      ...la,
      userId: inst!.id,
      role: 'INSTRUCTOR',
      permissions: new Set(ROLE_PERMISSIONS.INSTRUCTOR),
    });
    const subject = randomUUID();
    const submitted = await studentIssuesService.create(
      deps,
      reporter,
      { category: 'INSTRUCTOR', subject, description: 'Private incident details' },
      randomUUID(),
    );
    expect(submitted).toMatchObject({ ok: true, data: { submitted: true } });
    const rows = await studentIssuesService.list(deps, reviewer, {});
    const id = rows.data.find((row) => row.subject === subject)!.id;
    expect(
      await studentIssuesService.verify(
        deps,
        reviewer,
        id,
        { status: 'VERIFIED', note: 'Private note' },
        randomUUID(),
      ),
    ).toMatchObject({ ok: true });
    expect(
      (await studentIssuesService.list(deps, reviewer, {})).data.find((r) => r.id === id)?.events,
    ).toHaveLength(2);
    const client = await app.connect();
    try {
      await client.query('begin');
      for (const [actor, n] of [
        [reviewer, 1],
        [instructor, 0],
        [reporter, 0],
      ] as const) {
        await client.query("select set_config('portal.issue_session',$1,true)", [actor.sessionId]);
        expect(
          (await client.query('select * from student_issues where id=$1', [id])).rowCount,
        ).toBe(n);
        expect(
          (await client.query('select * from issue_events where issue_id=$1', [id])).rowCount,
        ).toBe(n * 2);
      }
      expect(
        (await client.query("update student_issues set status='RESOLVED' where id=$1", [id]))
          .rowCount,
      ).toBe(0);
    } finally {
      await client.query('rollback');
      client.release();
    }
    expect((await app.query('select * from student_issues')).rowCount).toBe(0);
  });
  it('runs real Central Manager work as the restricted role', async () => {
    const created = await stockService.createItem(
      deps,
      cm,
      { name: 'Role kit', quantity: 3, unitCostPaise: 100, destinationLabId: labId },
      randomUUID(),
    );
    if (!created.ok) throw new Error(JSON.stringify(created.error));
    const s = await shipmentsService.get(deps, cm, created.data.shipmentId!);
    const r = await shipmentsService.receive(
      deps,
      la,
      s!.id,
      {
        expectedVersion: s!.version,
        lines: [
          {
            shipmentLineId: s!.lines[0]!.id,
            quantityAccepted: 2,
            quantityFlagged: 1,
            flagReason: 'DAMAGED',
            flagNote: 'Cracked',
          },
        ],
      },
      randomUUID(),
    );
    expect(r.ok).toBe(true);
    const corrected = await stockService.correct(
      deps,
      cm,
      created.data.id,
      { expectedVersion: 1, name: 'Role kit v2' },
      randomUUID(),
    );
    expect(corrected.ok).toBe(true);
    expect(await allocationsRepository.quantitiesByStatus(deps.db, created.data.id)).toEqual({
      IN_LAB: 2,
      FLAGGED: 1,
    });
    // Sessions: create, resolve, delete (sign-out) all work under the role.
    const session = await createSession(deps.db, cm.userId, new Date(), {
      idleHours: 12,
      absoluteDays: 7,
    });
    expect(
      await resolveSession(deps.db, session.token, new Date(), { idleHours: 12, absoluteDays: 7 }),
    ).not.toBeNull();
    await app.query('DELETE FROM sessions WHERE id = $1', [session.idHash]);
  });

  it('cannot edit, delete or truncate history and evidence, or switch their protection off', async () => {
    const attempts = [
      `UPDATE history_lines SET note = 'tampered'`,
      `DELETE FROM history_lines`,
      `TRUNCATE history_lines`,
      `UPDATE photos SET storage_key = 'x'`,
      `DELETE FROM problems`,
      `UPDATE checklist_items SET label = 'x'`,
      `DELETE FROM users`,
      `DELETE FROM allocations`,
      `ALTER TABLE history_lines DISABLE TRIGGER ALL`,
      `DROP TRIGGER history_lines_append_only ON history_lines`,
      `ALTER TABLE history_lines OWNER TO lab_portal_app`,
    ];
    for (const statement of attempts) {
      await expect(app.query(statement), statement).rejects.toThrow(
        /permission denied|must be owner/,
      );
    }
    // Granting itself more rights is a no-op (PostgreSQL warns "no privileges were granted"): still refused.
    await app.query(`GRANT UPDATE ON history_lines TO lab_portal_app`);
    await expect(app.query(`UPDATE history_lines SET note = 'tampered'`)).rejects.toThrow(
      /permission denied/,
    );
    const { rows } = await owner.query(
      `SELECT count(*)::int AS n FROM history_lines WHERE note = 'tampered'`,
    );
    expect(rows[0].n).toBe(0);
  });
});
