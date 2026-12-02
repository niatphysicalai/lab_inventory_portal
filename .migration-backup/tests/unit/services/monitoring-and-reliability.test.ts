import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allocations, checklistVersions, items, labs } from '@/server/db/schema';
import {
  auditsRepository,
  checklistsRepository,
  dayEndRepository,
  itemsRepository,
} from '@/server/repositories';
import {
  checklistService,
  labsService,
  monitoringService,
  runCommand,
  shipmentsService,
  transfersService,
} from '@/server/services';
import { allocationsOf, createStock, failsWith, key, ok, setup, type Env } from './helpers';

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

describe('checklist (FR-18)', () => {
  it('each save is a new version from tomorrow; today keeps its list; history is preserved', async () => {
    await env.db.transaction((tx) =>
      checklistsRepository.insertVersion(
        tx,
        '2026-11-01',
        ['Lock cupboard', 'Lights off'],
        env.people.cm.id,
      ),
    );
    const today = await checklistService.get(env.deps, env.ctx.cm, {});
    expect(today?.items.map((i) => i.label)).toEqual(['Lock cupboard', 'Lights off']);

    // Rename, reorder, add, remove (drop "Lock cupboard").
    const saved = ok(
      await checklistService.update(
        env.deps,
        env.ctx.cm,
        {
          items: [
            { id: today!.items[1]!.id, label: 'All lights off' },
            { label: 'Charge batteries' },
          ],
        },
        key(),
      ),
    );
    expect(saved.effectiveFrom).toBe('2026-12-03');
    expect(
      (await checklistService.get(env.deps, env.ctx.cm, {}))?.items.map((i) => i.label),
    ).toEqual(['Lock cupboard', 'Lights off']);
    expect(
      (await checklistService.get(env.deps, env.ctx.cm, { day: '2026-12-03' }))?.items.map(
        (i) => i.label,
      ),
    ).toEqual(['All lights off', 'Charge batteries']);
    // Saving tomorrow's list again adds another version (append-only); the newest wins for that day.
    ok(
      await checklistService.update(
        env.deps,
        env.ctx.cm,
        { items: [{ label: 'Only this' }] },
        key(),
      ),
    );
    expect(
      (await checklistService.get(env.deps, env.ctx.cm, { day: '2026-12-03' }))?.items.map(
        (i) => i.label,
      ),
    ).toEqual(['Only this']);
    expect(await env.db.select().from(checklistVersions)).toHaveLength(3);

    failsWith(
      await checklistService.update(env.deps, env.ctx.cm, { items: [] }, key()),
      'VALIDATION_FAILED',
    );
    failsWith(
      await checklistService.update(env.deps, env.ctx.la, { items: [{ label: 'x' }] }, key()),
      'FORBIDDEN',
    );
  });
});

describe('monitoring reads (FR-19, FR-21, FR-22, FR-16, FR-17)', () => {
  it('Home shows pending work counts and the CM’s alerts', async () => {
    const { allocation } = await createStock(env, 'Sensor', 5);
    const s = ok(
      await shipmentsService.create(
        env.deps,
        env.ctx.cm,
        {
          toLabId: env.people.labA.id,
          lines: [{ allocationId: allocation.id, expectedVersion: 1, quantity: 5 }],
        },
        key(),
      ),
    );
    ok(
      await shipmentsService.receive(
        env.deps,
        env.ctx.la,
        s.id,
        {
          expectedVersion: 1,
          lines: [
            {
              shipmentLineId: s.lines[0]!.id,
              quantityAccepted: 3,
              quantityFlagged: 2,
              flagReason: 'DAMAGED',
              flagNote: 'Bent pins',
            },
          ],
        },
        key(),
      ),
    );
    ok(
      await transfersService.createRequest(
        env.deps,
        env.ctx.la2,
        { lines: [{ description: 'Sensor', quantity: 1 }], reason: 'Class' },
        key(),
      ),
    );
    await env.db.transaction(async (tx) => {
      const v = await checklistsRepository.insertVersion(
        tx,
        '2026-11-01',
        ['Lock'],
        env.people.cm.id,
      );
      await dayEndRepository.close(tx, {
        labId: env.people.labA.id,
        day: '2026-12-02',
        checklistVersionId: v.version.id,
        tickedItemIds: v.items.map((i) => i.id),
        closedById: env.people.la.id,
      });
    });

    const home = await monitoringService.home(env.deps, env.ctx.cm);
    const count = (k: string) => home.pending.find((p) => p.kind === k)!.count;
    expect(count('TRANSFER_REQUESTS_TO_DECIDE')).toBe(1);
    expect(count('FLAGGED_ITEMS')).toBe(1);
    expect(count('LABS_CLOSING')).toBe(0);
    expect(count('LABS_NOT_CLOSED_DAY')).toBe(1); // Lab B
    expect(home.alerts.map((a) => a.type).sort()).toEqual([
      'FLAGGED_ON_RECEIPT',
      'TRANSFER_REQUESTED',
    ]);
    expect(home.alerts.find((a) => a.type === 'FLAGGED_ON_RECEIPT')?.labName).toBe('Lab A');

    const problems = await monitoringService.problems(env.deps, env.ctx.cm, {});
    expect(problems.data[0]).toMatchObject({
      source: 'FLAGGED_ON_RECEIPT',
      quantity: 2,
      lab: { name: 'Lab A' },
      reportedBy: { name: 'Test LA A' },
    });

    const overview = await monitoringService.stockOverview(env.deps, env.ctx.cm);
    expect(overview.byStatus).toMatchObject({ IN_LAB: 3, FLAGGED: 2, WITH_CENTRAL_MANAGER: 0 });
    expect(overview.totalUnits).toBe(5);

    const dayEnd = await monitoringService.dayEnd(env.deps, env.ctx.cm, { day: '2026-12-02' });
    expect(dayEnd.map((d) => [d.lab.name, d.closed])).toEqual([
      ['Lab A', true],
      ['Lab B', false],
    ]);
    expect(dayEnd[0]!.record).toMatchObject({
      closedByName: 'Test LA A',
      checklistEffectiveFrom: '2026-11-01',
    });

    const labsList = await labsService.list(env.deps, env.ctx.cm, {});
    // Units held by the lab: the 2 flagged units of a CM shipment stay with the sender (the CM), not the lab.
    expect(labsList.data.find((l) => l.name === 'Lab A')).toMatchObject({
      itemCount: 3,
      dayClosedToday: true,
    });
  });

  it('shows submitted audit results only, with Missing counts', async () => {
    const { item, allocation } = await createStock(env, 'Scope', 1, 600_000);
    const s = ok(
      await shipmentsService.create(
        env.deps,
        env.ctx.cm,
        {
          toLabId: env.people.labA.id,
          lines: [{ allocationId: allocation.id, expectedVersion: 1, quantity: 1 }],
        },
        key(),
      ),
    );
    ok(
      await shipmentsService.receive(
        env.deps,
        env.ctx.la,
        s.id,
        {
          expectedVersion: 1,
          lines: [{ shipmentLineId: s.lines[0]!.id, quantityAccepted: 1, quantityFlagged: 0 }],
        },
        key(),
      ),
    );
    const [inLab] = await allocationsOf(env, item.id);
    const audit = await env.db.transaction((tx) =>
      auditsRepository.start(
        tx,
        { labId: env.people.labA.id, auditDate: '2026-12-02', startedById: env.people.la.id },
        [
          {
            allocationId: inLab!.id,
            itemId: item.id,
            quantity: 1,
            group: 'IN_LAB',
            mark: 'MISSING',
          },
        ],
      ),
    );
    expect((await monitoringService.audits(env.deps, env.ctx.cm, {})).data).toHaveLength(0); // not submitted
    await env.db.transaction((tx) => auditsRepository.submit(tx, audit.id, 1, env.people.la.id));
    const list = await monitoringService.audits(env.deps, env.ctx.cm, {
      labId: env.people.labA.id,
    });
    expect(list.data[0]).toMatchObject({
      lineCount: 1,
      missingCount: 1,
      lab: { name: 'Lab A' },
      submittedBy: { name: 'Test LA A' },
    });
    const detail = await monitoringService.audit(env.deps, env.ctx.cm, audit.id);
    expect(detail?.lines[0]).toMatchObject({ itemName: 'Scope', mark: 'MISSING', group: 'IN_LAB' });
  });

  it('reads require permissions from the account', async () => {
    // Campus-wide Home is the CM's; other roles hold home.read but get their own Home in later milestones.
    await expect(monitoringService.home(env.deps, env.ctx.student)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(monitoringService.home(env.deps, env.ctx.la)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(monitoringService.problems(env.deps, env.ctx.la, {})).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(labsService.list(env.deps, env.ctx.student, {})).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });
});

describe('reliability (D-012, D-013)', () => {
  it('an unexpected failure rolls back everything, returns INTERNAL and is logged', async () => {
    const r = await runCommand(
      env.deps,
      env.ctx.cm,
      { name: 'test.boom', idempotencyKey: key(), input: {} },
      async (tx) => {
        await tx.select().from(items); // reads inside the transaction are fine
        await itemsRepository.insertWithAllocation(
          tx,
          {
            name: 'Half-written',
            unitCostPaise: 1,
            serialOrTag: null,
            createdById: env.people.cm.id,
            totalQuantity: 1,
          },
          {
            status: 'WITH_CENTRAL_MANAGER',
            responsibleUserId: env.people.cm.id,
            labId: null,
            destinationLabId: null,
            shipmentId: null,
            studentRequestId: null,
            studentId: null,
          },
        );
        throw new Error('database connection lost');
      },
    );
    const err = failsWith(r, 'INTERNAL')!;
    expect(err.message).toMatch(/Nothing was saved/);
    expect(await env.db.select().from(items)).toHaveLength(0);
    expect(env.logs).toEqual([
      expect.objectContaining({ level: 'error', event: 'test.boom.failed' }),
    ]);
  });

  it('the database’s commit-time quantity check rolls back a command that loses units', async () => {
    const { item, allocation } = await createStock(env, 'Bolt', 10);
    const r = await runCommand(
      env.deps,
      env.ctx.cm,
      { name: 'test.lose', idempotencyKey: key(), input: {} },
      async (tx) => {
        const { eq } = await import('drizzle-orm');
        await tx
          .update(allocations)
          .set({ quantity: 7, version: allocation.version + 1 })
          .where(eq(allocations.id, allocation.id));
      },
    );
    failsWith(r, 'INTERNAL');
    expect((await allocationsOf(env, item.id))[0]).toMatchObject({ quantity: 10, version: 1 });
  });

  it('a failed command does not consume its idempotency key, so a corrected retry runs', async () => {
    const { allocation } = await createStock(env, 'Nut', 3);
    const k = key();
    const input = {
      toLabId: env.people.labA.id,
      lines: [{ allocationId: allocation.id, expectedVersion: 1, quantity: 3 }],
    };
    await env.db
      .update(labs)
      .set({ lifecycle: 'CLOSING', closingStartedAt: new Date(), version: 2 });
    failsWith(await shipmentsService.create(env.deps, env.ctx.cm, input, k), 'LAB_NOT_ACTIVE');
    await env.db.update(labs).set({ lifecycle: 'ACTIVE', closingStartedAt: null, version: 3 });
    const retry = await shipmentsService.create(env.deps, env.ctx.cm, input, k);
    expect(retry.ok && !retry.replayed).toBe(true);
  });

  it('refuses commands without an idempotency key and unauthorised commands before any write', async () => {
    failsWith(
      await labsService.create(
        env.deps,
        env.ctx.cm,
        { name: 'X', collegeKey: 'X', collegeName: 'X', location: 'X' },
        '',
      ),
      'BAD_REQUEST',
    );
    failsWith(
      await labsService.create(
        env.deps,
        env.ctx.instructor,
        { name: 'X', collegeKey: 'X', collegeName: 'X', location: 'X' },
        key(),
      ),
      'FORBIDDEN',
    );
    expect(await env.db.select().from(labs)).toHaveLength(2);
  });
});
