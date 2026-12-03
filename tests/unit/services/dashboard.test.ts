import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { centralRequestLines, centralRequests, labs, shipments } from '@/server/db/schema';
import { checklistsRepository, dayEndRepository } from '@/server/repositories';
import {
  handbacksService,
  labsService,
  shipmentsService,
  transfersService,
} from '@/server/services';
import { dashboardService } from '@/server/services/overview/dashboard-service';
import { createStock, key, ok, setup, type Env } from './helpers';

vi.setConfig({ testTimeout: 30_000 });

let env: Env;
beforeEach(async () => {
  env = await setup();
}, 60_000);
afterEach(async () => {
  await env.close();
}, 60_000);

const NOW = new Date('2026-12-02T06:30:00.000Z'); // 12:00 IST on 2 Dec

/** Inserts an ACTIONED request to Lab A with a LAB_TO_CENTRAL shipment in the given state (test fixture). */
async function insertCampusRequest(
  itemId: string,
  quantity: number,
  state: 'RESERVED' | 'IN_TRANSIT',
  shortfallNote?: string,
) {
  return env.db.transaction(async (tx) => {
    const [req] = await tx
      .insert(centralRequests)
      .values({ labId: env.people.labA.id, requestedById: env.people.cm.id, reason: 'Needed' })
      .returning();
    await tx.insert(centralRequestLines).values({ centralRequestId: req!.id, itemId, quantity });
    const [ship] = await tx
      .insert(shipments)
      .values({
        kind: 'LAB_TO_CENTRAL',
        state,
        fromLabId: env.people.labA.id,
        createdById: env.people.la.id,
        senderId: env.people.la.id,
        centralRequestId: req!.id,
        shippedAt: state === 'IN_TRANSIT' ? NOW : null,
      })
      .returning();
    await tx
      .update(centralRequests)
      .set({
        state: 'ACTIONED',
        version: 2,
        actionedById: env.people.la.id,
        actionedAt: NOW,
        resultingShipmentId: ship!.id,
        shortfallNote: shortfallNote ?? null,
      })
      .where(eq(centralRequests.id, req!.id));
    return { requestId: req!.id, shipmentId: ship!.id };
  });
}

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
    expect(d.transferRequests).toEqual({ total: 0, items: [] });
    expect(d.stockRequests).toEqual({ total: 0, items: [] });
    expect(d.campusRequests).toEqual({ total: 0, items: [] });
    // Removed from Home (D-030 section 2): no activity feed, incoming or problems lists.
    expect(d).not.toHaveProperty('recent');
    expect(d).not.toHaveProperty('incoming');
    expect(d).not.toHaveProperty('problems');
    expect(d).not.toHaveProperty('yesterday');
    expect(d.labOperations.closing).toEqual([]);
    expect(await dashboardService.navCounts(env.deps, env.ctx.cm)).toEqual({
      incoming: 0,
      requests: 0,
      problems: 0,
    });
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

  it('counts open problem records (not units) and hand-backs in transit (Incoming badge)', async () => {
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
    // One flagged line of 2 units is one open problem record (the sidebar badge counts records).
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
    expect((await dashboardService.navCounts(env.deps, env.ctx.cm)).incoming).toBe(0);
  });

  it('Incoming badge also counts campus-request shipments in transit (LAB_TO_CENTRAL)', async () => {
    const { item } = await createStock(env, 'Router', 6);
    const { requestId, shipmentId } = await insertCampusRequest(item.id, 6, 'IN_TRANSIT');
    expect((await dashboardService.navCounts(env.deps, env.ctx.cm)).incoming).toBe(1);
    const d = await dashboardService.dashboard(env.deps, env.ctx.cm);
    expect(d.campusRequests.items[0]).toMatchObject({ id: requestId, progress: 'On the way' });
    // Completed shipments are no longer outstanding and no longer counted.
    await env.db
      .update(shipments)
      .set({ state: 'COMPLETED', completedAt: NOW, version: 2 })
      .where(eq(shipments.id, shipmentId));
    expect((await dashboardService.navCounts(env.deps, env.ctx.cm)).incoming).toBe(0);
    expect((await dashboardService.dashboard(env.deps, env.ctx.cm)).campusRequests.total).toBe(0);
  });

  it('lists the Central Manager own outstanding requests to campuses with plain progress', async () => {
    const { item } = await createStock(env, 'Sensor kit', 10);
    const [waiting] = await env.db
      .insert(centralRequests)
      .values({ labId: env.people.labA.id, requestedById: env.people.cm.id, reason: 'Audit' })
      .returning();
    await env.db
      .insert(centralRequestLines)
      .values({ centralRequestId: waiting!.id, itemId: item.id, quantity: 4 });
    const prepared = await insertCampusRequest(item.id, 3, 'RESERVED', 'Only 3 were left');
    const d = await dashboardService.dashboard(env.deps, env.ctx.cm);
    expect(d.campusRequests.total).toBe(2);
    expect(d.overview.campusRequests).toBe(2);
    const byId = new Map(d.campusRequests.items.map((r) => [r.id, r]));
    expect(byId.get(waiting!.id)).toMatchObject({
      lab: { name: 'Lab A' },
      totalQuantity: 4,
      lines: [{ description: 'Sensor kit', quantity: 4 }],
      progress: 'Waiting for Test LA A to prepare',
      responsible: 'Test LA A',
      partlySent: false,
    });
    expect(byId.get(prepared.requestId)).toMatchObject({
      progress: 'Prepared, waiting to ship',
      partlySent: true,
    });
    // A waiting campus request is not a Lab Manager request and never inflates the Requests badge.
    expect((await dashboardService.navCounts(env.deps, env.ctx.cm)).requests).toBe(0);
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
