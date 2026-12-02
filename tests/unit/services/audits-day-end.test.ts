import { eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { labs } from '@/server/db/schema';
import {
  auditsRepository,
  checklistsRepository,
  dayEndRepository,
  itemsRepository,
} from '@/server/repositories';
import { monitoringService } from '@/server/services';
import { setup, type Env } from './helpers';
import { summariseDayEnd, type DayEndChecklistRowView } from '@/data-access/views-audits';

vi.setConfig({ testTimeout: 30_000 });

let env: Env;
beforeEach(async () => {
  env = await setup();
}, 60_000);
afterEach(async () => {
  await env.close();
}, 60_000);

/** Inserts a submitted audit for a lab with one line marked as given. */
async function submittedAudit(labId: string, auditDate: string, mark: 'PRESENT' | 'MISSING') {
  const { allocation } = await env.db.transaction((tx) =>
    itemsRepository.insertWithAllocation(
      tx,
      {
        name: `Item ${auditDate}`,
        unitCostPaise: 100,
        serialOrTag: null,
        createdById: env.people.cm.id,
        totalQuantity: 1,
      },
      {
        status: 'IN_LAB',
        responsibleUserId: env.people.la.id,
        labId,
        destinationLabId: null,
        shipmentId: null,
        studentRequestId: null,
        studentId: null,
      },
    ),
  );
  const audit = await env.db.transaction((tx) =>
    auditsRepository.start(tx, { labId, auditDate, startedById: env.people.la.id }, [
      {
        allocationId: allocation.id,
        itemId: allocation.itemId,
        quantity: 1,
        group: 'IN_LAB',
        mark,
      },
    ]),
  );
  await env.db.transaction((tx) => auditsRepository.submit(tx, audit.id, 1, env.people.la.id));
  return audit;
}

describe('Audits page reads (D-029)', () => {
  it('filters by campus, inclusive date range and missing-only', async () => {
    await submittedAudit(env.people.labA.id, '2026-11-30', 'PRESENT');
    await submittedAudit(env.people.labA.id, '2026-12-01', 'MISSING');
    await submittedAudit(env.people.labB.id, '2026-12-02', 'PRESENT');

    const list = (q: object) => monitoringService.audits(env.deps, env.ctx.cm, q);
    expect((await list({})).data).toHaveLength(3);
    expect((await list({ labId: env.people.labB.id })).data.map((a) => a.auditDate)).toEqual([
      '2026-12-02',
    ]);
    // Both ends of the range are included.
    expect((await list({ from: '2026-12-01', to: '2026-12-02' })).data).toHaveLength(2);
    expect((await list({ from: '2026-11-30', to: '2026-11-30' })).data).toHaveLength(1);
    expect((await list({ from: '2026-12-03' })).data).toHaveLength(0);
    const missing = await list({ missing: '1' });
    expect(missing.data.map((a) => [a.auditDate, a.missingCount])).toEqual([['2026-12-01', 1]]);
    expect(missing.page.total).toBe(1);
    expect((await list({ missing: '1', labId: env.people.labB.id })).data).toHaveLength(0);
  });
});

describe('Day-End Checklist reads (D-029)', () => {
  async function closeDay(labId: string, day: string, versionId: string, ids: string[]) {
    await env.db.transaction((tx) =>
      dayEndRepository.close(tx, {
        labId,
        day,
        checklistVersionId: versionId,
        tickedItemIds: ids,
        closedById: env.people.la.id,
      }),
    );
  }

  it('shows a past day with the checklist version in force then, not today’s', async () => {
    const [old, current] = await env.db.transaction(async (tx) => [
      await checklistsRepository.insertVersion(
        tx,
        '2026-11-01',
        ['Lock cupboard', 'Lights off'],
        env.people.cm.id,
      ),
      await checklistsRepository.insertVersion(
        tx,
        '2026-12-01',
        ['Charge batteries'],
        env.people.cm.id,
      ),
    ]);
    await closeDay(
      env.people.labA.id,
      '2026-11-20',
      old!.version.id,
      old!.items.map((i) => i.id),
    );

    const rows = await monitoringService.dayEnd(env.deps, env.ctx.cm, { day: '2026-11-20' });
    const a = rows.find((r) => r.lab.id === env.people.labA.id)!;
    expect(a.closed).toBe(true);
    expect(a.record?.checklistEffectiveFrom).toBe('2026-11-01');
    expect(a.answers.map((x) => [x.label, x.ticked])).toEqual([
      ['Lock cupboard', true],
      ['Lights off', true],
    ]);
    expect(a.answers.map((x) => x.label)).not.toContain('Charge batteries');
    expect(current!.version.id).not.toBe(old!.version.id);
    const b = rows.find((r) => r.lab.id === env.people.labB.id)!;
    expect(b.closed).toBe(false);
    expect(b.answers).toEqual([]);
  });

  it('splits completed and not completed, excludes deactivated, and matches Home for today', async () => {
    const v = await env.db.transaction((tx) =>
      checklistsRepository.insertVersion(tx, '2026-11-01', ['Lock'], env.people.cm.id),
    );
    await closeDay(env.people.labA.id, '2026-12-02', v.version.id, [v.items[0]!.id]);

    const rows = (await monitoringService.dayEnd(env.deps, env.ctx.cm, {
      day: '2026-12-02',
    })) as DayEndChecklistRowView[];
    const s = summariseDayEnd(rows, 'all');
    expect([s.completed, s.notCompleted, s.activeTotal]).toEqual([1, 1, 2]);
    expect(summariseDayEnd(rows, 'completed').visible.map((r) => r.lab.name)).toEqual(['Lab A']);
    expect(summariseDayEnd(rows, 'open').visible.map((r) => r.lab.name)).toEqual(['Lab B']);

    const home = await monitoringService.home(env.deps, env.ctx.cm);
    expect(home.pending.find((p) => p.kind === 'LABS_NOT_CLOSED_DAY')!.count).toBe(s.notCompleted);

    await env.db
      .update(labs)
      .set({
        lifecycle: 'DEACTIVATED',
        closingStartedAt: new Date(),
        deactivatedAt: new Date(),
        version: sql`${labs.version} + 1`,
      })
      .where(eq(labs.id, env.people.labB.id));
    const after = await monitoringService.dayEnd(env.deps, env.ctx.cm, { day: '2026-12-02' });
    expect(after.map((r) => r.lab.name)).toEqual(['Lab A']);
  });
});
