import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { alerts, historyLines, labs, sessions, users } from '@/server/db/schema';
import { handbacksService, labsService, peopleService, shipmentsService } from '@/server/services';
import { DEFAULT_INITIAL_PASSWORD, verifyPassword } from '@/server/auth/password';
import {
  allocationsOf,
  createStock,
  failsWith,
  key,
  lendToStudent,
  ok,
  setup,
  unitsByStatus,
  type Env,
} from './helpers';

// Each test runs real transactions on a fresh in-process PostgreSQL; allow for a busy machine.
vi.setConfig({ testTimeout: 30_000 });

let env: Env;
// Starting PGlite and migrating can be slow when many test files start at once.
beforeEach(async () => {
  env = await setup();
}, 60_000);
afterEach(async () => {
  await env.close();
}, 60_000);

async function stockInLabA(e: Env, name: string, quantity: number) {
  const { item, allocation } = await createStock(e, name, quantity);
  const s = ok(
    await shipmentsService.create(
      e.deps,
      e.ctx.cm,
      {
        toLabId: e.people.labA.id,
        lines: [{ allocationId: allocation.id, expectedVersion: 1, quantity }],
      },
      key(),
    ),
  );
  ok(
    await shipmentsService.receive(
      e.deps,
      e.ctx.la,
      s.id,
      {
        expectedVersion: 1,
        lines: [{ shipmentLineId: s.lines[0]!.id, quantityAccepted: quantity, quantityFlagged: 0 }],
      },
      key(),
    ),
  );
  return { item, inLab: (await allocationsOf(e, item.id)).find((a) => a.status === 'IN_LAB')! };
}

const labVersion = async (e: Env, id: string) =>
  (await e.db.select().from(labs).where(eq(labs.id, id)))[0]!.version;

describe('lab management', () => {
  it('creates and edits labs; one lab per college', async () => {
    const lab = ok(
      await labsService.create(
        env.deps,
        env.ctx.cm,
        { name: 'Lab C', collegeKey: 'COL-C', collegeName: 'College C', location: 'Block 1' },
        key(),
      ),
    );
    expect(lab).toMatchObject({ lifecycle: 'ACTIVE', version: 1 });
    const dup = failsWith(
      await labsService.create(
        env.deps,
        env.ctx.cm,
        { name: 'Other', collegeKey: 'col-c', collegeName: 'X', location: 'Y' },
        key(),
      ),
      'DUPLICATE',
    )!;
    expect(dup.message).toMatch(/A lab already exists for this college/);
    expect(dup.fieldErrors).toEqual([
      { path: 'collegeKey', message: 'A lab already exists for this college.' },
    ]);
    const edited = ok(
      await labsService.update(
        env.deps,
        env.ctx.cm,
        lab.id,
        { expectedVersion: 1, location: 'Block 2' },
        key(),
      ),
    );
    expect(edited).toMatchObject({ location: 'Block 2', version: 2 });
    failsWith(
      await labsService.update(
        env.deps,
        env.ctx.cm,
        lab.id,
        { expectedVersion: 1, name: 'Stale' },
        key(),
      ),
      'ITEM_CHANGED',
    );
    failsWith(
      await labsService.create(
        env.deps,
        env.ctx.la,
        { name: 'N', collegeKey: 'K', collegeName: 'C', location: 'L' },
        key(),
      ),
      'FORBIDDEN',
    );
  });

  it('assigns staff: only an active person of the right role, one lab per Lab Manager; Instructors cover many labs', async () => {
    const lab = ok(
      await labsService.create(
        env.deps,
        env.ctx.cm,
        { name: 'Lab C', collegeKey: 'COL-C', collegeName: 'College C', location: 'B' },
        key(),
      ),
    );
    failsWith(
      await labsService.assignStaff(
        env.deps,
        env.ctx.cm,
        lab.id,
        { expectedVersion: 1, labAssociateId: env.people.instructor.id, instructorId: null },
        key(),
      ),
      'VALIDATION_FAILED',
    );
    failsWith(
      await labsService.assignStaff(
        env.deps,
        env.ctx.cm,
        lab.id,
        { expectedVersion: 1, labAssociateId: env.people.la.id, instructorId: null },
        key(),
      ),
      'DUPLICATE',
    );
    const assigned = ok(
      await labsService.assignStaff(
        env.deps,
        env.ctx.cm,
        lab.id,
        { expectedVersion: 1, labAssociateId: null, instructorId: env.people.instructor.id },
        key(),
      ),
    );
    expect(assigned.instructorId).toBe(env.people.instructor.id); // third lab for the same Instructor
  });

  it('replacing a Lab Manager moves everything they hold for the lab, with one history line each (Q-12 decision)', async () => {
    const a = await stockInLabA(env, 'Kit', 5);
    await lendToStudent(env, a.inLab.id, 1, 'HANDED_OVER');
    const newLa = ok(
      await peopleService.create(
        env.deps,
        env.ctx.cm,
        { name: 'New LA', niatId: 'N-NEW-LA', email: 'new.la@example.org', role: 'LAB_ASSOCIATE' },
        key(),
      ),
    );
    const result = ok(
      await labsService.assignStaff(
        env.deps,
        env.ctx.cm,
        env.people.labA.id,
        {
          expectedVersion: await labVersion(env, env.people.labA.id),
          labAssociateId: newLa.staff.id,
          instructorId: env.people.instructor.id,
        },
        key(),
      ),
    );
    expect(result.reassigned).toEqual({ allocations: 2, units: 5 });
    const after = await allocationsOf(env, a.item.id);
    expect(after.every((x) => x.responsibleUserId === newLa.staff.id)).toBe(true);
    expect(after.map((x) => x.status).sort()).toEqual(['HANDED_OVER', 'IN_LAB']); // statuses unchanged
    const lines = await env.db
      .select()
      .from(historyLines)
      .where(eq(historyLines.eventType, 'RESPONSIBILITY_REASSIGNED'));
    expect(lines).toHaveLength(2);
    expect(
      lines.every(
        (l) => l.fromResponsibleId === env.people.la.id && l.toResponsibleId === newLa.staff.id,
      ),
    ).toBe(true);
  });

  it('begin deactivation of an empty lab finishes at once (decision 2026-12-02); reactivate brings it back', async () => {
    const r = ok(
      await labsService.beginDeactivation(
        env.deps,
        env.ctx.cm,
        env.people.labB.id,
        { expectedVersion: 1 },
        key(),
      ),
    );
    expect(r.lifecycle).toBe('DEACTIVATED');
    expect(r.blockers).toEqual([]);
    const back = ok(
      await labsService.reactivate(
        env.deps,
        env.ctx.cm,
        env.people.labB.id,
        { expectedVersion: r.version },
        key(),
      ),
    );
    expect(back).toMatchObject({
      lifecycle: 'ACTIVE',
      closingStartedAt: null,
      deactivatedAt: null,
    });
  });

  it('closure: Closing → hand-back → CM accepts the last item → Deactivated (FR-03, W8)', async () => {
    const { item, inLab } = await stockInLabA(env, 'Arduino', 4);
    const closing = ok(
      await labsService.beginDeactivation(
        env.deps,
        env.ctx.cm,
        env.people.labA.id,
        { expectedVersion: await labVersion(env, env.people.labA.id) },
        key(),
      ),
    );
    expect(closing.lifecycle).toBe('CLOSING');
    expect(closing.blockers).toEqual([{ kind: 'HELD', status: 'IN_LAB', units: 4 }]);
    const laAlerts = (await env.db.select().from(alerts))
      .filter((a) => a.recipientId === env.people.la.id)
      .map((a) => a.type);
    expect(laAlerts).toContain('LAB_DEACTIVATION_STARTED');
    // Closing labs can't receive and can't be reactivated (Q-37).
    failsWith(
      await labsService.reactivate(
        env.deps,
        env.ctx.cm,
        env.people.labA.id,
        { expectedVersion: closing.version },
        key(),
      ),
      'TRANSITION_NOT_ALLOWED',
    );

    // Lab Associate ships everything back (shared operation, T-08).
    const back = ok(
      await handbacksService.ship(
        env.deps,
        env.ctx.la,
        { lines: [{ allocationId: inLab.id, expectedVersion: inLab.version, quantity: 4 }] },
        key(),
      ),
    );
    expect((await handbacksService.listIncoming(env.deps, env.ctx.cm)).map((s) => s.id)).toEqual([
      back.id,
    ]);
    expect((await allocationsOf(env, item.id))[0]).toMatchObject({
      status: 'IN_TRANSIT',
      responsibleUserId: env.people.la.id,
    });
    const progress = await labsService.closingProgress(env.deps, env.ctx.cm, env.people.labA.id);
    expect(progress?.canFinish).toBe(false);

    const receipt = ok(
      await shipmentsService.receive(
        env.deps,
        env.ctx.cm,
        back.id,
        {
          expectedVersion: 1,
          lines: [{ shipmentLineId: back.lines[0]!.id, quantityAccepted: 4, quantityFlagged: 0 }],
        },
        key(),
      ),
    );
    expect(receipt.lab).toMatchObject({ lifecycle: 'DEACTIVATED' });
    expect(await unitsByStatus(env, item.id)).toEqual({ WITH_CENTRAL_MANAGER: 4 });
  });

  it('a flagged hand-back keeps the lab Closing, with the Lab Manager still responsible (§10, Q-16)', async () => {
    const { item, inLab } = await stockInLabA(env, 'Drone', 3);
    ok(
      await labsService.beginDeactivation(
        env.deps,
        env.ctx.cm,
        env.people.labA.id,
        { expectedVersion: await labVersion(env, env.people.labA.id) },
        key(),
      ),
    );
    const back = ok(
      await handbacksService.ship(
        env.deps,
        env.ctx.la,
        { lines: [{ allocationId: inLab.id, expectedVersion: inLab.version, quantity: 3 }] },
        key(),
      ),
    );
    failsWith(
      await shipmentsService.receive(
        env.deps,
        env.ctx.la,
        back.id,
        {
          expectedVersion: 1,
          lines: [{ shipmentLineId: back.lines[0]!.id, quantityAccepted: 3, quantityFlagged: 0 }],
        },
        key(),
      ),
      'FORBIDDEN',
    );
    const receipt = ok(
      await shipmentsService.receive(
        env.deps,
        env.ctx.cm,
        back.id,
        {
          expectedVersion: 1,
          lines: [
            {
              shipmentLineId: back.lines[0]!.id,
              quantityAccepted: 2,
              quantityFlagged: 1,
              flagReason: 'MISSING',
              flagNote: 'Only two arrived',
            },
          ],
        },
        key(),
      ),
    );
    expect(receipt.lab).toMatchObject({ lifecycle: 'CLOSING' });
    const flagged = (await allocationsOf(env, item.id)).find((a) => a.status === 'FLAGGED')!;
    expect(flagged).toMatchObject({
      responsibleUserId: env.people.la.id,
      labId: env.people.labA.id,
      quantity: 1,
    });
    const progress = await labsService.closingProgress(env.deps, env.ctx.cm, env.people.labA.id);
    expect(progress?.blockers).toEqual([{ kind: 'HELD', status: 'FLAGGED', units: 1 }]);
  });

  it('items with a student block closure; hand-back needs a Closing lab', async () => {
    const { inLab } = await stockInLabA(env, 'Camera', 2);
    failsWith(
      await handbacksService.ship(
        env.deps,
        env.ctx.la,
        { lines: [{ allocationId: inLab.id, expectedVersion: inLab.version, quantity: 1 }] },
        key(),
      ),
      'LAB_NOT_CLOSING',
    );
    const held = await lendToStudent(env, inLab.id, 1, 'WITH_STUDENT');
    expect(held.status).toBe('WITH_STUDENT');
    const closing = ok(
      await labsService.beginDeactivation(
        env.deps,
        env.ctx.cm,
        env.people.labA.id,
        { expectedVersion: await labVersion(env, env.people.labA.id) },
        key(),
      ),
    );
    expect(closing.blockers.map((b) => b.kind)).toEqual(
      expect.arrayContaining(['WITH_STUDENT', 'HELD', 'OPEN_REQUESTS']),
    );
    const closingList = await labsService.listClosing(env.deps, env.ctx.cm);
    expect(closingList.map((c) => c.lab.id)).toEqual([env.people.labA.id]);
  });
});

describe('people management', () => {
  it('creates staff with a unique NIAT ID (case-insensitive), optional email, and never changes roles', async () => {
    const created = ok(
      await peopleService.create(
        env.deps,
        env.ctx.cm,
        { name: 'Asha', niatId: ' N24ASHA01 ', email: 'Asha@Example.org', role: 'INSTRUCTOR' },
        key(),
      ),
    );
    expect(created.staff).toMatchObject({
      niatId: 'N24ASHA01',
      email: 'asha@example.org',
      role: 'INSTRUCTOR',
      status: 'ACTIVE',
    });
    // Every new account starts on the shared initial password and is asked to change it at first sign-in.
    expect(created.temporaryPassword).toBe(DEFAULT_INITIAL_PASSWORD);
    const [row] = await env.db.select().from(users).where(eq(users.id, created.staff.id));
    expect(row!.mustChangePassword).toBe(true);
    expect(await verifyPassword(row!.passwordHash, DEFAULT_INITIAL_PASSWORD)).toBe(true);

    // Email is optional: missing, empty and null all store no email.
    for (const [n, email] of [
      ['N24NOMAIL1', undefined],
      ['N24NOMAIL2', ''],
      ['N24NOMAIL3', null],
    ] as const) {
      const noEmail = ok(
        await peopleService.create(
          env.deps,
          env.ctx.cm,
          { name: `No Mail ${n}`, niatId: n, email, role: 'LAB_ASSOCIATE' },
          key(),
        ),
      );
      expect(noEmail.staff).toMatchObject({ niatId: n, email: null });
    }

    // NIAT ID is required and unique (case-insensitive), including against students.
    failsWith(
      await peopleService.create(
        env.deps,
        env.ctx.cm,
        { name: 'No ID', email: 'noid@example.org', role: 'LAB_ASSOCIATE' },
        key(),
      ),
      'VALIDATION_FAILED',
    );
    failsWith(
      await peopleService.create(
        env.deps,
        env.ctx.cm,
        { name: 'Blank ID', niatId: '   ', role: 'LAB_ASSOCIATE' },
        key(),
      ),
      'VALIDATION_FAILED',
    );
    const dupId = failsWith(
      await peopleService.create(
        env.deps,
        env.ctx.cm,
        { name: 'Dup', niatId: 'n24asha01', role: 'LAB_ASSOCIATE' },
        key(),
      ),
      'DUPLICATE',
    );
    expect(dupId?.fieldErrors).toEqual([{ path: 'niatId', message: 'Already used by Asha.' }]);
    failsWith(
      await peopleService.create(
        env.deps,
        env.ctx.cm,
        { name: 'Dup Student', niatId: 'n-stu-1', role: 'LAB_ASSOCIATE' },
        key(),
      ),
      'DUPLICATE',
    );
    // A given email must still be unique.
    failsWith(
      await peopleService.create(
        env.deps,
        env.ctx.cm,
        { name: 'Dup', niatId: 'N24DUPMAIL', email: 'ASHA@example.org', role: 'LAB_ASSOCIATE' },
        key(),
      ),
      'DUPLICATE',
    );
    failsWith(
      await peopleService.create(
        env.deps,
        env.ctx.cm,
        { name: 'Boss', niatId: 'N24BOSS', role: 'CENTRAL_MANAGER' },
        key(),
      ),
      'VALIDATION_FAILED',
    );
    failsWith(
      await peopleService.update(
        env.deps,
        env.ctx.cm,
        created.staff.id,
        { expectedVersion: 1, role: 'LAB_ASSOCIATE' },
        key(),
      ),
      'VALIDATION_FAILED',
    );
    failsWith(
      await peopleService.update(
        env.deps,
        env.ctx.cm,
        created.staff.id,
        { expectedVersion: 1, niatId: 'N-LA-A' },
        key(),
      ),
      'DUPLICATE',
    );
    failsWith(
      await peopleService.update(
        env.deps,
        env.ctx.cm,
        created.staff.id,
        { expectedVersion: 1, email: 'la.a@example.org' },
        key(),
      ),
      'DUPLICATE',
    );
    // Keeping one's own NIAT ID (any case) is not a clash.
    const renamed = ok(
      await peopleService.update(
        env.deps,
        env.ctx.cm,
        created.staff.id,
        { expectedVersion: 1, name: 'Asha K', niatId: 'n24asha01' },
        key(),
      ),
    );
    expect(renamed).toMatchObject({ name: 'Asha K', role: 'INSTRUCTOR', version: 2 });
    // The email can be cleared and the NIAT ID changed.
    const cleared = ok(
      await peopleService.update(
        env.deps,
        env.ctx.cm,
        created.staff.id,
        { expectedVersion: 2, niatId: 'N24ASHA02', email: '' },
        key(),
      ),
    );
    expect(cleared).toMatchObject({ niatId: 'N24ASHA02', email: null, version: 3 });
  });

  it('deactivates (never deletes), ends sessions, and warns about what the person still holds (Q-29)', async () => {
    await stockInLabA(env, 'Kit', 3);
    await env.db
      .insert(sessions)
      .values({ id: 'a'.repeat(64), userId: env.people.la.id, expiresAt: new Date('2027-01-01') });
    const r = ok(
      await peopleService.deactivate(
        env.deps,
        env.ctx.cm,
        env.people.la.id,
        { expectedVersion: 1 },
        key(),
      ),
    );
    expect(r).toMatchObject({
      status: 'DEACTIVATED',
      warnings: { responsibleUnits: 3, labs: [{ name: 'Lab A' }] },
    });
    expect(await env.db.select().from(sessions)).toHaveLength(0);
    const [row] = await env.db.select().from(users).where(eq(users.id, env.people.la.id));
    expect(row).toMatchObject({ status: 'DEACTIVATED', name: 'Test LA A' }); // identity preserved
    failsWith(
      await peopleService.deactivate(
        env.deps,
        env.ctx.cm,
        env.people.la.id,
        { expectedVersion: 2 },
        key(),
      ),
      'TRANSITION_NOT_ALLOWED',
    );
    failsWith(
      await peopleService.deactivate(
        env.deps,
        env.ctx.cm,
        env.people.cm.id,
        { expectedVersion: 1 },
        key(),
      ),
      'NOT_FOUND',
    );
  });

  it('replaces a person on all their labs and reassigns their items in one transaction (W10)', async () => {
    const a = await stockInLabA(env, 'Kit', 2);
    const newLa = ok(
      await peopleService.create(
        env.deps,
        env.ctx.cm,
        { name: 'New LA', niatId: 'N-NEW-LA', role: 'LAB_ASSOCIATE' },
        key(),
      ),
    );
    failsWith(
      await peopleService.replace(
        env.deps,
        env.ctx.cm,
        env.people.la.id,
        { expectedVersion: 1, replacementId: env.people.instructor.id },
        key(),
      ),
      'VALIDATION_FAILED',
    );
    failsWith(
      await peopleService.replace(
        env.deps,
        env.ctx.cm,
        env.people.la.id,
        { expectedVersion: 1, replacementId: env.people.la2.id },
        key(),
      ),
      'DUPLICATE',
    );
    const r = ok(
      await peopleService.replace(
        env.deps,
        env.ctx.cm,
        env.people.la.id,
        { expectedVersion: 1, replacementId: newLa.staff.id },
        key(),
      ),
    );
    expect(r.labs.map((l) => l.name)).toEqual(['Lab A']);
    expect(r.reassigned).toEqual({ allocations: 1, units: 2 });
    expect((await allocationsOf(env, a.item.id))[0]!.responsibleUserId).toBe(newLa.staff.id);
    const instructorSwap = ok(
      await peopleService.create(
        env.deps,
        env.ctx.cm,
        { name: 'New Ins', niatId: 'N-NEW-INS', role: 'INSTRUCTOR' },
        key(),
      ),
    );
    const r2 = ok(
      await peopleService.replace(
        env.deps,
        env.ctx.cm,
        env.people.instructor.id,
        { expectedVersion: 1, replacementId: instructorSwap.staff.id },
        key(),
      ),
    );
    expect(r2.labs).toHaveLength(2); // Instructor covers both labs
  });
});
