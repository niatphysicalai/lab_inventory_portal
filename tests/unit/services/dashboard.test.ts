import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { labs } from '@/server/db/schema';
import { checklistsRepository, dayEndRepository } from '@/server/repositories';
import {
  handbacksService,
  labsService,
  shipmentsService,
  transfersService,
} from '@/server/services';
import { dashboardService, istDayRange } from '@/server/services/overview/dashboard-service';
import { createStock, key, ok, setup, type Env } from './helpers';

vi.setConfig({ testTimeout: 30_000 });

let env: Env;
beforeEach(async () => {
  env = await setup();
}, 60_000);
afterEach(async () => {
  await env.close();
}, 60_000);

/** Sends `quantity` of a fresh item from the Central Store to a lab at instant `at`. */
async function sendTo(labId: string, name: string, quantity: number, at: Date) {
  env.setNow(at);
  const { allocation } = await createStock(env, name, quantity);
  return ok(
    await shipmentsService.create(
      env.deps,
      env.ctx.cm,
      { toLabId: labId, lines: [{ allocationId: allocation.id, expectedVersion: 1, quantity }] },
      key(),
    ),
  );
}

const NOW = new Date('2026-12-02T06:30:00.000Z'); // 12:00 IST on 2 Dec

describe('IST day window', () => {
  it('covers 00:00 IST to the next 00:00 IST', () => {
    const { from, to } = istDayRange('2026-12-01');
    expect(from.toISOString()).toBe('2026-11-30T18:30:00.000Z');
    expect(to.toISOString()).toBe('2026-12-01T18:30:00.000Z');
  });
});

describe('Home dashboard reads (D-029)', () => {
  it('is for the Central Manager only', async () => {
    await expect(dashboardService.dashboard(env.deps, env.ctx.la)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(dashboardService.navCounts(env.deps, env.ctx.student)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('shows empty states when nothing has happened', async () => {
    const d = await dashboardService.dashboard(env.deps, env.ctx.cm);
    expect(d.today).toBe('2026-12-02');
    expect(d.yesterday).toMatchObject({ day: '2026-12-01', isEmpty: true, entries: [] });
    expect(d.yesterday.counts).toEqual({
      sentToCampuses: 0,
      receivedBack: 0,
      transfersInitiated: 0,
      itemsAccepted: 0,
      itemsFlagged: 0,
      corrections: 0,
    });
    expect(d.transferRequests).toEqual({ total: 0, items: [] });
    expect(d.stockRequests).toEqual({ total: 0, items: [] });
    expect(d.incoming).toEqual({ total: 0, items: [] });
    expect(d.problems).toEqual({ total: 0, items: [] });
    expect(d.recent).toEqual([]);
    expect(d.labOperations.closing).toEqual([]);
    expect(await dashboardService.navCounts(env.deps, env.ctx.cm)).toEqual({
      incoming: 0,
      requests: 0,
      problems: 0,
    });
  });

  it('yesterday uses the IST calendar day, including both boundaries, and tells You from others apart', async () => {
    // 23:59:59 IST on 30 Nov: before the window.
    await sendTo(env.people.labA.id, 'Too early', 9, new Date('2026-11-30T18:29:59.000Z'));
    // 00:00:00 IST on 1 Dec: first moment of yesterday.
    const s1 = await sendTo(
      env.people.labA.id,
      'Arduino Uno R4',
      20,
      new Date('2026-11-30T18:30:00.000Z'),
    );
    // The Lab Associate accepts it during yesterday.
    env.setNow(new Date('2026-12-01T04:00:00.000Z'));
    ok(
      await shipmentsService.receive(
        env.deps,
        env.ctx.la,
        s1.id,
        {
          expectedVersion: 1,
          lines: [{ shipmentLineId: s1.lines[0]!.id, quantityAccepted: 20, quantityFlagged: 0 }],
        },
        key(),
      ),
    );
    // 23:59:59 IST on 1 Dec: last moment of yesterday.
    await sendTo(env.people.labB.id, 'Sensor', 2, new Date('2026-12-01T18:29:59.000Z'));
    // 00:00:00 IST on 2 Dec: today, excluded.
    await sendTo(env.people.labB.id, 'Too late', 7, new Date('2026-12-01T18:30:00.000Z'));
    env.setNow(NOW);

    const d = await dashboardService.dashboard(env.deps, env.ctx.cm);
    expect(d.yesterday.isEmpty).toBe(false);
    expect(d.yesterday.counts.sentToCampuses).toBe(22);
    const texts = d.yesterday.entries.map((e) => e.text);
    expect(texts).toContain('Sent 20 × Arduino Uno R4 to Lab A');
    expect(texts).toContain('Sent 2 × Sensor to Lab B');
    expect(texts.join('|')).not.toContain('Too early');
    expect(texts.join('|')).not.toContain('Too late');
    expect(d.yesterday.entries.find((e) => e.text.startsWith('Sent 20'))).toMatchObject({
      byYou: true,
      kind: 'SENT',
    });
    expect(d.yesterday.entries.find((e) => e.text.includes('accepted'))).toMatchObject({
      byYou: false,
      actorName: 'Test LA A',
    });
    // Recent activity is real wording, never a vague placeholder or an internal note.
    expect(d.recent.length).toBeGreaterThan(0);
    for (const e of d.recent) expect(e.text).not.toMatch(/something changed/i);
  });

  it('splits waiting requests with the shared classification and counts match the sidebar', async () => {
    const { item } = await createStock(env, 'Servo', 10);
    // Covered by the Central Store.
    ok(
      await transfersService.createRequest(
        env.deps,
        env.ctx.la,
        {
          lines: [{ description: 'Servo', itemId: item.id, quantity: 4 }],
          reason: 'Robotics class',
        },
        key(),
      ),
    );
    // Free text: needs a source.
    ok(
      await transfersService.createRequest(
        env.deps,
        env.ctx.la2,
        { lines: [{ description: 'Soldering iron', quantity: 2 }], reason: 'Workshop' },
        key(),
      ),
    );
    // Known item but more than the Central Store holds: needs a source.
    ok(
      await transfersService.createRequest(
        env.deps,
        env.ctx.la2,
        { lines: [{ description: 'Servo', itemId: item.id, quantity: 50 }], reason: 'Bulk' },
        key(),
      ),
    );
    const d = await dashboardService.dashboard(env.deps, env.ctx.cm);
    expect(d.stockRequests.total).toBe(1);
    expect(d.stockRequests.items[0]).toMatchObject({
      lab: { name: 'Lab A' },
      totalQuantity: 4,
      lines: [{ description: 'Servo', quantity: 4, centralAvailable: 10 }],
    });
    expect(d.transferRequests.total).toBe(2);
    expect(d.transferRequests.items.every((r) => r.supplyingCampus === null)).toBe(true);
    expect(d.transferRequests.items.map((r) => r.lab.name)).toEqual(['Lab B', 'Lab B']);
    const nav = await dashboardService.navCounts(env.deps, env.ctx.cm);
    expect(nav.requests).toBe(d.transferRequests.total + d.stockRequests.total);
    expect(d.overview.requestsWaiting).toBe(nav.requests);
  });

  it('counts open problem records (not units) and hand-backs in transit', async () => {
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
    const d = await dashboardService.dashboard(env.deps, env.ctx.cm);
    // One flagged line of 2 units is one open problem record.
    expect(d.problems.total).toBe(1);
    expect(d.problems.items[0]).toMatchObject({
      sourceLabel: 'Flagged on receipt',
      quantity: 2,
      lab: { name: 'Lab A' },
    });
    expect(d.yesterday.counts.itemsFlagged).toBe(0); // happened today, not yesterday
    expect(d.recent.map((e) => e.text)).toContain('Flagged 2 × Sensor at Lab A');
    expect((await dashboardService.navCounts(env.deps, env.ctx.cm)).problems).toBe(1);

    // Hand-back: the lab begins closing, ships what it holds back; it shows under Incoming and Lab operations.
    const [labRow] = await env.db.select().from(labs).where(eq(labs.id, env.people.labA.id));
    ok(
      await labsService.beginDeactivation(
        env.deps,
        env.ctx.cm,
        labRow!.id,
        { expectedVersion: labRow!.version },
        key(),
      ),
    );
    const held = await env.db.query.allocations.findFirst({
      where: (a, { and: all, eq: is }) => all(is(a.labId, labRow!.id), is(a.status, 'IN_LAB')),
    });
    const back = ok(
      await handbacksService.ship(
        env.deps,
        env.ctx.la,
        { lines: [{ allocationId: held!.id, expectedVersion: held!.version, quantity: 3 }] },
        key(),
      ),
    );
    const afterShip = await dashboardService.dashboard(env.deps, env.ctx.cm);
    expect(afterShip.incoming.total).toBe(1);
    expect(afterShip.incoming.items[0]).toMatchObject({
      lab: { name: 'Lab A' },
      units: 3,
      status: 'In transit',
    });
    expect(afterShip.labOperations.closing).toEqual([
      { id: labRow!.id, name: 'Lab A', stillInLab: 0, onTheWay: 3 },
    ]);
    expect((await dashboardService.navCounts(env.deps, env.ctx.cm)).incoming).toBe(1);

    // The Central Manager receives it: counted under Received back the next day.
    ok(
      await shipmentsService.receive(
        env.deps,
        env.ctx.cm,
        back.id,
        {
          expectedVersion: back.version,
          lines: [{ shipmentLineId: back.lines[0]!.id, quantityAccepted: 3, quantityFlagged: 0 }],
        },
        key(),
      ),
    );
    env.setNow(new Date(NOW.getTime() + 24 * 3_600_000));
    const next = await dashboardService.dashboard(env.deps, env.ctx.cm);
    expect(next.incoming.total).toBe(0);
    expect(next.yesterday.counts).toMatchObject({ receivedBack: 1, itemsAccepted: 3 });
    expect(next.yesterday.entries.map((e) => e.text)).toContain(
      'Received back 3 × Sensor from Lab A',
    );
  });

  it('lab operations uses the same day-end records as the Day-End page, for today in IST', async () => {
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
    const d = await dashboardService.dashboard(env.deps, env.ctx.cm);
    expect(d.labOperations).toMatchObject({
      today: '2026-12-02',
      activeLabs: 2,
      notClosedToday: [{ name: 'Lab B' }],
    });
    // Just after midnight IST the next day, nobody has closed that day yet.
    env.setNow(new Date('2026-12-02T18:31:00.000Z'));
    const next = await dashboardService.dashboard(env.deps, env.ctx.cm);
    expect(next.labOperations.today).toBe('2026-12-03');
    expect(next.labOperations.notClosedToday.map((l) => l.name)).toEqual(['Lab A', 'Lab B']);
  });
});
