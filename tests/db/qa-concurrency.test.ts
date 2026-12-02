/**
 * QA phase (2026-12-02): concurrency stress on real PostgreSQL (npm run test:db). Needs TEST_DATABASE_URL pointing
 * at a THROWAWAY database whose name contains "test"; skipped otherwise. Test IDs refer to docs/testing/TEST_CASES.md.
 *
 * Every scenario races several sessions, each on its own connection pool, then checks the QA acceptance criteria:
 * only one incompatible action succeeds; quantities are conserved and never negative; every allocation has a valid
 * status and one responsible person; history lines match the committed operations; losers leave no partial rows.
 */
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AuthContext } from '@/contracts/auth/context';
import { ROLE_PERMISSIONS } from '@/contracts/auth/permissions';
import * as schema from '@/server/db/schema';
import { allocationsRepository } from '@/server/repositories';
import {
  shipmentsService,
  stockService,
  transfersService,
  type ServiceDeps,
} from '@/server/services';
import { activeCentralManager } from './shared-cm';

const url = process.env.TEST_DATABASE_URL;
const safe = !!url && /test/i.test(new URL(url).pathname);
const SESSIONS = 8;

const ctxFor = (
  id: string,
  role: 'CENTRAL_MANAGER' | 'LAB_ASSOCIATE',
  scope: AuthContext['labScope'],
): AuthContext => ({
  userId: id,
  role,
  name: role,
  sessionId: randomUUID(),
  labScope: scope,
  permissions: new Set(ROLE_PERMISSIONS[role]),
  requestId: randomUUID(),
});

type Db = NodePgDatabase<typeof schema>;
const rows = async <T>(db: Db, q: ReturnType<typeof sql>) =>
  ((await db.execute(q)) as unknown as { rows: T[] }).rows;

describe.skipIf(!safe)('real PostgreSQL: QA concurrency stress', () => {
  const pools: Pool[] = [];
  const deps: ServiceDeps[] = [];
  let db: Db;
  let cm: AuthContext;
  let laA: AuthContext;
  let labA: string;
  let labB: string;

  beforeAll(async () => {
    for (let i = 0; i < SESSIONS; i++) {
      const pool = new Pool({ connectionString: url, max: 2 });
      pools.push(pool);
      deps.push({ db: drizzle(pool, { schema }) });
    }
    await migrate(drizzle(pools[0]!), { migrationsFolder: 'db/migrations' });
    db = deps[0]!.db as Db;
    const tag = randomUUID().slice(0, 8);
    const cmRow = await activeCentralManager(db);
    const makeLab = async (n: string) => {
      const [la] = await db
        .insert(schema.users)
        .values({
          role: 'LAB_ASSOCIATE',
          name: `QA LA ${n}`,
          email: `qa-la-${n}-${tag}@example.org`,
        })
        .returning();
      const [lab] = await db
        .insert(schema.labs)
        .values({
          name: `QA lab ${n} ${tag}`,
          location: 'X',
          collegeKey: `QA-${n}-${tag}`,
          collegeName: 'QA',
          labAssociateId: la!.id,
        })
        .returning();
      return { la: la!, lab: lab! };
    };
    const a = await makeLab('a');
    const b = await makeLab('b');
    labA = a.lab.id;
    labB = b.lab.id;
    cm = ctxFor(cmRow!.id, 'CENTRAL_MANAGER', { kind: 'ALL' });
    laA = ctxFor(a.la.id, 'LAB_ASSOCIATE', { kind: 'LABS', labIds: [labA] });
  }, 120_000);

  afterAll(async () => {
    await Promise.all(pools.map((p) => p.end()));
  });

  /** Invariants that must hold for one item after any race. */
  async function assertItemConsistent(itemId: string, expectedTotal: number) {
    const allocs = await rows<{ quantity: number; status: string; responsible_user_id: string }>(
      db,
      sql`select quantity, status, responsible_user_id from allocations where item_id = ${itemId}`,
    );
    const [item] = await rows<{ total_quantity: number }>(
      db,
      sql`select total_quantity from items where id = ${itemId}`,
    );
    expect(item!.total_quantity).toBe(expectedTotal);
    expect(allocs.reduce((s, a) => s + a.quantity, 0)).toBe(expectedTotal);
    for (const a of allocs) {
      expect(a.quantity).toBeGreaterThan(0);
      expect(a.status).toBeTruthy();
      expect(a.responsible_user_id).toBeTruthy();
    }
  }
  const historyCounts = async (itemId: string) =>
    Object.fromEntries(
      (
        await rows<{ event_type: string; n: string }>(
          db,
          sql`select event_type, count(*) as n from history_lines where item_id = ${itemId} group by event_type`,
        )
      ).map((r) => [r.event_type, Number(r.n)]),
    );
  const shipmentsFor = async (itemId: string) =>
    Number(
      (
        await rows<{ n: string }>(
          db,
          sql`select count(distinct shipment_id) as n from shipment_lines where item_id = ${itemId}`,
        )
      )[0]!.n,
    );

  it('CON-01: eight sessions send the same stock at once; exactly one wins, nothing partial is left', async () => {
    const item = await stockService.createItem(
      deps[0]!,
      cm,
      { name: 'QA race servo', quantity: 10, unitCostPaise: 100 },
      randomUUID(),
    );
    if (!item.ok) throw new Error(JSON.stringify(item.error));
    const [alloc] = await allocationsRepository.listByItem(db, item.data.id);
    const body = {
      toLabId: labA,
      lines: [{ allocationId: alloc!.id, expectedVersion: 1, quantity: 3 }],
    };
    const results = await Promise.all(
      deps.map((d) => shipmentsService.create(d, cm, body, randomUUID())),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    for (const r of results.filter((x) => !x.ok))
      expect(r).toMatchObject({ ok: false, error: { code: 'ITEM_CHANGED' } });
    expect(await allocationsRepository.quantitiesByStatus(db, item.data.id)).toEqual({
      WITH_CENTRAL_MANAGER: 7,
      IN_TRANSIT: 3,
    });
    await assertItemConsistent(item.data.id, 10);
    expect(await historyCounts(item.data.id)).toEqual({ STOCK_CREATED: 1, SHIPMENT_SENT: 1 });
    expect(await shipmentsFor(item.data.id)).toBe(1);
  });

  it('CON-02: sessions that retry with fresh data drain stock exactly, never below zero', async () => {
    const item = await stockService.createItem(
      deps[0]!,
      cm,
      { name: 'QA race wheel', quantity: 10, unitCostPaise: 100 },
      randomUUID(),
    );
    if (!item.ok) throw new Error(JSON.stringify(item.error));
    const worker = async (d: ServiceDeps) => {
      for (let attempt = 0; attempt < 40; attempt++) {
        const allocs = await allocationsRepository.listByItem(d.db, item.data.id);
        const atCm = allocs.find((a) => a.status === 'WITH_CENTRAL_MANAGER');
        if (!atCm || atCm.quantity < 3) return 'none-left' as const;
        const r = await shipmentsService.create(
          d,
          cm,
          {
            toLabId: labA,
            lines: [{ allocationId: atCm.id, expectedVersion: atCm.version, quantity: 3 }],
          },
          randomUUID(),
        );
        if (r.ok) return 'sent' as const;
        if (r.error.code !== 'ITEM_CHANGED') return r.error.code;
      }
      return 'gave-up' as const;
    };
    const outcomes = await Promise.all(deps.map(worker));
    const sent = outcomes.filter((o) => o === 'sent').length;
    expect(outcomes.every((o) => o === 'sent' || o === 'none-left')).toBe(true);
    expect(sent).toBe(3); // 3 + 3 + 3 = 9 of 10; the last unit stays with the Central Manager
    expect(await allocationsRepository.quantitiesByStatus(db, item.data.id)).toEqual({
      WITH_CENTRAL_MANAGER: 1,
      IN_TRANSIT: 9,
    });
    await assertItemConsistent(item.data.id, 10);
    expect(await historyCounts(item.data.id)).toEqual({ STOCK_CREATED: 1, SHIPMENT_SENT: sent });
    expect(await shipmentsFor(item.data.id)).toBe(sent);
  });

  it('CON-03: two transfers reserving the same lab stock at once; one wins, the other is told it changed', async () => {
    const item = await stockService.createItem(
      deps[0]!,
      cm,
      { name: 'QA race arm', quantity: 6, unitCostPaise: 100, destinationLabId: labA },
      randomUUID(),
    );
    if (!item.ok) throw new Error(JSON.stringify(item.error));
    const s = await shipmentsService.get(deps[0]!, cm, item.data.shipmentId!);
    const recv = await shipmentsService.receive(
      deps[0]!,
      laA,
      s!.id,
      {
        expectedVersion: s!.version,
        lines: [{ shipmentLineId: s!.lines[0]!.id, quantityAccepted: 6, quantityFlagged: 0 }],
      },
      randomUUID(),
    );
    expect(recv.ok).toBe(true);
    const [inLab] = (await allocationsRepository.listByItem(db, item.data.id)).filter(
      (a) => a.status === 'IN_LAB',
    );
    const body = {
      fromLabId: labA,
      toLabId: labB,
      lines: [{ allocationId: inLab!.id, expectedVersion: inLab!.version, quantity: 4 }],
    };
    const results = await Promise.all(
      deps.slice(0, 4).map((d) => transfersService.start(d, cm, body, randomUUID())),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    for (const r of results.filter((x) => !x.ok))
      expect(r).toMatchObject({ ok: false, error: { code: 'ITEM_CHANGED' } });
    expect(await allocationsRepository.quantitiesByStatus(db, item.data.id)).toEqual({
      IN_LAB: 2,
      RESERVED_FOR_TRANSFER: 4,
    });
    await assertItemConsistent(item.data.id, 6);
    expect(await historyCounts(item.data.id)).toEqual({
      STOCK_CREATED: 1,
      SHIPMENT_SENT: 1,
      ACCEPTED: 1,
      TRANSFER_STARTED: 1,
    });
  });

  it('CON-04: eight simultaneous receipts of one shipment (different keys): accepted once', async () => {
    const item = await stockService.createItem(
      deps[0]!,
      cm,
      { name: 'QA race sensor', quantity: 5, unitCostPaise: 100, destinationLabId: labA },
      randomUUID(),
    );
    if (!item.ok) throw new Error(JSON.stringify(item.error));
    const s = await shipmentsService.get(deps[0]!, cm, item.data.shipmentId!);
    const body = {
      expectedVersion: s!.version,
      lines: [{ shipmentLineId: s!.lines[0]!.id, quantityAccepted: 5, quantityFlagged: 0 }],
    };
    const results = await Promise.all(
      deps.map((d) => shipmentsService.receive(d, laA, s!.id, body, randomUUID())),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    for (const r of results.filter((x) => !x.ok))
      expect(['ITEM_CHANGED', 'ALREADY_DONE', 'CONFLICT']).toContain(
        (r as { error: { code: string } }).error.code,
      );
    expect(await allocationsRepository.quantitiesByStatus(db, item.data.id)).toEqual({ IN_LAB: 5 });
    await assertItemConsistent(item.data.id, 5);
    expect(await historyCounts(item.data.id)).toEqual({
      STOCK_CREATED: 1,
      SHIPMENT_SENT: 1,
      ACCEPTED: 1,
    });
  });
});
