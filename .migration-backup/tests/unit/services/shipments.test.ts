import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { alerts, problems, shipments } from '@/server/db/schema';
import { allocationsRepository } from '@/server/repositories';
import { labsService, shipmentsService, stockService } from '@/server/services';
import {
  allocationsOf,
  createStock,
  failsWith,
  key,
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

async function send(
  e: Env,
  allocationId: string,
  expectedVersion: number,
  quantity: number,
  toLabId = e.people.labA.id,
) {
  return shipmentsService.create(
    e.deps,
    e.ctx.cm,
    { toLabId, lines: [{ allocationId, expectedVersion, quantity }] },
    key(),
  );
}

describe('shipments and the shared receipt service', () => {
  it('PRD worked example: 100 → ship 30 → accept 25, flag 5 → 70 / 25 / 5 with the right holders', async () => {
    const { item, allocation } = await createStock(env, 'Sensor', 100);
    const shipment = ok(await send(env, allocation.id, 1, 30));
    expect(await unitsByStatus(env, item.id)).toEqual({ WITH_CENTRAL_MANAGER: 70, IN_TRANSIT: 30 });
    const moving = (await allocationsOf(env, item.id)).find((a) => a.status === 'IN_TRANSIT')!;
    expect(moving.responsibleUserId).toBe(env.people.cm.id); // the sender stays responsible

    // The receiving Lab Associate gets a §9 alert.
    const laAlerts = (await env.db.select().from(alerts)).filter(
      (a) => a.recipientId === env.people.la.id,
    );
    expect(laAlerts.map((a) => a.type)).toEqual(['SHIPMENT_SENT']);

    const receipt = ok(
      await shipmentsService.receive(
        env.deps,
        env.ctx.la,
        shipment.id,
        {
          expectedVersion: shipment.version,
          lines: [
            {
              shipmentLineId: shipment.lines[0]!.id,
              quantityAccepted: 25,
              quantityFlagged: 5,
              flagReason: 'DAMAGED',
              flagNote: 'Crushed box',
            },
          ],
        },
        key(),
      ),
    );
    expect(receipt).toMatchObject({ accepted: 25, flagged: 5, shipmentCompleted: true });
    expect(await unitsByStatus(env, item.id)).toEqual({
      WITH_CENTRAL_MANAGER: 70,
      IN_LAB: 25,
      FLAGGED: 5,
    });
    const after = await allocationsOf(env, item.id);
    expect(after.find((a) => a.status === 'IN_LAB')!.responsibleUserId).toBe(env.people.la.id);
    expect(after.find((a) => a.status === 'FLAGGED')!.responsibleUserId).toBe(env.people.cm.id); // stays with the sender
    expect(after.find((a) => a.status === 'WITH_CENTRAL_MANAGER')!.responsibleUserId).toBe(
      env.people.cm.id,
    );

    // Problem recorded, CM alerted, permanent history written for every step.
    const [problem] = await env.db.select().from(problems);
    expect(problem).toMatchObject({
      source: 'FLAGGED_ON_RECEIPT',
      quantity: 5,
      labId: env.people.labA.id,
      note: 'Damaged: Crushed box',
    });
    const cmAlerts = (await env.db.select().from(alerts)).filter(
      (a) => a.recipientId === env.people.cm.id,
    );
    expect(cmAlerts.map((a) => a.type)).toEqual(['FLAGGED_ON_RECEIPT']);
    const history = await stockService.historyLines(env.deps, env.ctx.cm, item.id, {
      pageSize: 100,
    });
    expect(history.data.map((h) => h.eventType).sort()).toEqual([
      'ACCEPTED',
      'FLAGGED',
      'SHIPMENT_SENT',
      'STOCK_CREATED',
    ]);
    const [s] = await env.db.select().from(shipments);
    expect(s).toMatchObject({ state: 'COMPLETED' });
  });

  it('repeated submission with the same key is replayed, not applied twice', async () => {
    const { item, allocation } = await createStock(env, 'Wheel', 10);
    const k = key();
    const input = {
      toLabId: env.people.labA.id,
      lines: [{ allocationId: allocation.id, expectedVersion: 1, quantity: 4 }],
    };
    const first = await shipmentsService.create(env.deps, env.ctx.cm, input, k);
    const second = await shipmentsService.create(env.deps, env.ctx.cm, input, k);
    expect(first.ok && second.ok).toBe(true);
    if (first.ok && second.ok) {
      expect(second.replayed).toBe(true);
      expect(second.data).toEqual(first.data);
    }
    expect(await unitsByStatus(env, item.id)).toEqual({ WITH_CENTRAL_MANAGER: 6, IN_TRANSIT: 4 });
    expect(await env.db.select().from(shipments)).toHaveLength(1);
    // Same key, different body → refused.
    failsWith(
      await shipmentsService.create(
        env.deps,
        env.ctx.cm,
        { ...input, lines: [{ ...input.lines[0]!, quantity: 1 }] },
        k,
      ),
      'IDEMPOTENCY_KEY_REUSED',
    );
  });

  it('stale state: the first action wins and the second is told the item has changed', async () => {
    const { item, allocation } = await createStock(env, 'Battery', 10);
    ok(await send(env, allocation.id, 1, 3));
    // A second person still holding version 1 tries to ship from the same allocation.
    const second = failsWith(
      await send(env, allocation.id, 1, 3, env.people.labB.id),
      'ITEM_CHANGED',
    )!;
    expect(second.current?.version).toBe(2);
    expect(await unitsByStatus(env, item.id)).toEqual({ WITH_CENTRAL_MANAGER: 7, IN_TRANSIT: 3 });
  });

  it('refuses insufficient quantity and rolls back every line of the shipment', async () => {
    const a = await createStock(env, 'Cable', 5);
    const b = await createStock(env, 'Switch', 2);
    const r = await shipmentsService.create(
      env.deps,
      env.ctx.cm,
      {
        toLabId: env.people.labA.id,
        lines: [
          { allocationId: a.allocation.id, expectedVersion: 1, quantity: 5 },
          { allocationId: b.allocation.id, expectedVersion: 1, quantity: 3 },
        ],
      },
      key(),
    );
    failsWith(r, 'VALIDATION_FAILED');
    expect(await unitsByStatus(env, a.item.id)).toEqual({ WITH_CENTRAL_MANAGER: 5 }); // first line undone
    expect(await env.db.select().from(shipments)).toHaveLength(0);
  });

  it('only ships stock that is With Central Manager, to an Active lab with a Lab Associate (Q-27)', async () => {
    const { allocation } = await createStock(env, 'Gear', 4);
    // No Lab Associate on Lab B.
    ok(
      await labsService.assignStaff(
        env.deps,
        env.ctx.cm,
        env.people.labB.id,
        { expectedVersion: 1, labAssociateId: null, instructorId: env.people.instructor.id },
        key(),
      ),
    );
    failsWith(await send(env, allocation.id, 1, 1, env.people.labB.id), 'TRANSITION_NOT_ALLOWED');
    // Closing lab.
    ok(
      await labsService.beginDeactivation(
        env.deps,
        env.ctx.cm,
        env.people.labB.id,
        { expectedVersion: 2 },
        key(),
      ),
    );
    failsWith(await send(env, allocation.id, 1, 1, env.people.labB.id), 'LAB_NOT_ACTIVE');
    // Stock already in transit can't be shipped again.
    ok(await send(env, allocation.id, 1, 4));
    failsWith(await send(env, allocation.id, 2, 1), 'TRANSITION_NOT_ALLOWED');
  });

  it('a receipt by the wrong Lab Associate is refused; a second receipt is told it already happened', async () => {
    const { allocation } = await createStock(env, 'Drone frame', 2);
    const shipment = ok(await send(env, allocation.id, 1, 2));
    const body = {
      expectedVersion: 1,
      lines: [{ shipmentLineId: shipment.lines[0]!.id, quantityAccepted: 2, quantityFlagged: 0 }],
    };
    failsWith(
      await shipmentsService.receive(env.deps, env.ctx.la2, shipment.id, body, key()),
      'NOT_FOUND',
    );
    failsWith(
      await shipmentsService.receive(env.deps, env.ctx.instructor, shipment.id, body, key()),
      'FORBIDDEN',
    );
    ok(await shipmentsService.receive(env.deps, env.ctx.la, shipment.id, body, key()));
    // Duplicate acceptance attempt (new key, same stale version) → first action won.
    failsWith(
      await shipmentsService.receive(env.deps, env.ctx.la, shipment.id, body, key()),
      'ITEM_CHANGED',
    );
    failsWith(
      await shipmentsService.receive(
        env.deps,
        env.ctx.la,
        shipment.id,
        { ...body, expectedVersion: 2 },
        key(),
      ),
      'ITEM_CHANGED',
    );
    const [a] = await allocationsRepository.listByItem(env.db, allocation.itemId);
    expect(a).toMatchObject({ status: 'IN_LAB', quantity: 2 });
  });

  it('receives lines one at a time; the shipment completes with the last line', async () => {
    const a = await createStock(env, 'Kit A', 3);
    const b = await createStock(env, 'Kit B', 3);
    const shipment = ok(
      await shipmentsService.create(
        env.deps,
        env.ctx.cm,
        {
          toLabId: env.people.labA.id,
          lines: [
            { allocationId: a.allocation.id, expectedVersion: 1, quantity: 3 },
            { allocationId: b.allocation.id, expectedVersion: 1, quantity: 3 },
          ],
        },
        key(),
      ),
    );
    const [l1, l2] = shipment.lines;
    const r1 = ok(
      await shipmentsService.receive(
        env.deps,
        env.ctx.la,
        shipment.id,
        {
          expectedVersion: 1,
          lines: [{ shipmentLineId: l1!.id, quantityAccepted: 3, quantityFlagged: 0 }],
        },
        key(),
      ),
    );
    expect(r1.shipmentCompleted).toBe(false);
    const r2 = ok(
      await shipmentsService.receive(
        env.deps,
        env.ctx.la,
        shipment.id,
        {
          expectedVersion: 2,
          lines: [
            {
              shipmentLineId: l2!.id,
              quantityAccepted: 0,
              quantityFlagged: 3,
              flagReason: 'MISSING',
              flagNote: 'Not in box',
            },
          ],
        },
        key(),
      ),
    );
    expect(r2.shipmentCompleted).toBe(true);
    expect(await unitsByStatus(env, b.item.id)).toEqual({ FLAGGED: 3 });
  });

  it('refuses a receipt that does not add up or has no note, and changes nothing', async () => {
    const { item, allocation } = await createStock(env, 'Lidar', 4);
    const shipment = ok(await send(env, allocation.id, 1, 4));
    const line = shipment.lines[0]!.id;
    failsWith(
      await shipmentsService.receive(
        env.deps,
        env.ctx.la,
        shipment.id,
        {
          expectedVersion: 1,
          lines: [{ shipmentLineId: line, quantityAccepted: 3, quantityFlagged: 0 }],
        },
        key(),
      ),
      'VALIDATION_FAILED',
    );
    failsWith(
      await shipmentsService.receive(
        env.deps,
        env.ctx.la,
        shipment.id,
        {
          expectedVersion: 1,
          lines: [
            {
              shipmentLineId: line,
              quantityAccepted: 3,
              quantityFlagged: 1,
              flagReason: 'MISSING',
            },
          ],
        },
        key(),
      ),
      'VALIDATION_FAILED',
    );
    expect(await unitsByStatus(env, item.id)).toEqual({ IN_TRANSIT: 4 });
  });

  it('lists open shipments with what is moving', async () => {
    const { allocation } = await createStock(env, 'Camera', 2);
    ok(await send(env, allocation.id, 1, 2));
    const list = await shipmentsService.list(env.deps, env.ctx.cm, { state: 'IN_TRANSIT' });
    expect(list.data[0]).toMatchObject({
      kind: 'CENTRAL_TO_LAB',
      units: 2,
      unitsReceived: 0,
      itemsSummary: '2 × Camera',
      toLab: { name: 'Lab A' },
    });
    expect(await shipmentsService.get(env.deps, env.ctx.la2, list.data[0]!.id)).toBeNull(); // other lab's shipment
    const detail = await shipmentsService.get(env.deps, env.ctx.la, list.data[0]!.id);
    expect(detail?.lines[0]).toMatchObject({ itemName: 'Camera', quantitySent: 2 });
  });
});
