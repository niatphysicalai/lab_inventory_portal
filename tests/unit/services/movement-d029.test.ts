/**
 * D-029 movement rules: Central Store fulfilment of a Lab Associate request, the immutable movement note, and a
 * campus-to-campus transfer carried through to a partial acceptance. Lab Associate steps (ship, accept, flag)
 * run only here, through the SAME services with a Lab Associate AuthContext — there is no UI path for them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { historyLines, problems, shipments, transferRequests } from '@/server/db/schema';
import { shipmentsService, transfersService } from '@/server/services';
import { movementReadsService } from '@/server/services/movement/movement-reads-service';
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

vi.setConfig({ testTimeout: 30_000 });

let env: Env;
beforeEach(async () => {
  env = await setup();
}, 60_000);
afterEach(async () => {
  await env.close();
}, 60_000);

const NOTE = 'Courier: BlueDart, expected in 3 days. Fragile.';

async function requestFromLabB(e: Env, itemId: string, quantity: number) {
  return ok(
    await transfersService.createRequest(
      e.deps,
      e.ctx.la2,
      { lines: [{ description: 'Arduino kit', itemId, quantity }], reason: 'New batch' },
      key(),
    ),
  );
}

const historyFor = (e: Env, shipmentId: string) =>
  e.db.select().from(historyLines).where(eq(historyLines.shipmentId, shipmentId));

describe('D-029 Central Store fulfilment with a note', () => {
  it('ships In transit with the CM responsible, stores the note on the shipment and history, and actions the request', async () => {
    const { item, allocation } = await createStock(env, 'Arduino kit', 20);
    const request = await requestFromLabB(env, item.id, 5);

    // Read-only availability used by Requests (reserves nothing).
    expect(await movementReadsService.centralAvailability(env.deps, env.ctx.cm, [item.id])).toEqual(
      { [item.id]: 20 },
    );

    const shipment = ok(
      await shipmentsService.create(
        env.deps,
        env.ctx.cm,
        {
          toLabId: env.people.labB.id,
          lines: [{ allocationId: allocation.id, expectedVersion: 1, quantity: 5 }],
          note: `  ${NOTE}  `,
          transferRequestId: request.id,
          transferRequestVersion: request.version,
        },
        key(),
      ),
    );
    expect(shipment).toMatchObject({
      kind: 'CENTRAL_TO_LAB',
      state: 'IN_TRANSIT',
      note: NOTE,
      transferRequestId: request.id,
    });

    expect(await unitsByStatus(env, item.id)).toEqual({ WITH_CENTRAL_MANAGER: 15, IN_TRANSIT: 5 });
    const moving = (await allocationsOf(env, item.id)).find((a) => a.status === 'IN_TRANSIT')!;
    expect(moving.responsibleUserId).toBe(env.people.cm.id); // sender stays responsible
    expect(moving.destinationLabId).toBe(env.people.labB.id);

    const [stored] = await env.db.select().from(shipments).where(eq(shipments.id, shipment.id));
    expect(stored!.note).toBe(NOTE);
    const history = await historyFor(env, shipment.id);
    expect(history).toHaveLength(1); // one status change, one permanent line
    expect(history[0]!.note).toBe(NOTE);

    const [decided] = await env.db
      .select()
      .from(transferRequests)
      .where(eq(transferRequests.id, request.id));
    expect(decided).toMatchObject({ state: 'ACTIONED', resultingShipmentId: shipment.id });

    // Movements in progress shows it with the note and the receiving Lab Associate.
    const open = await movementReadsService.movements(env.deps, env.ctx.cm, { open: true });
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({
      id: shipment.id,
      note: NOTE,
      transferRequestId: request.id,
      units: 5,
      unitsAccepted: 0,
      unitsFlagged: 0,
      receiver: { id: env.people.la2.id },
    });

    // The request is decided: fulfilling it again is refused and moves nothing.
    const [rest] = (await allocationsOf(env, item.id)).filter(
      (a) => a.status === 'WITH_CENTRAL_MANAGER',
    );
    failsWith(
      await shipmentsService.create(
        env.deps,
        env.ctx.cm,
        {
          toLabId: env.people.labB.id,
          lines: [{ allocationId: rest!.id, expectedVersion: rest!.version, quantity: 5 }],
          transferRequestId: request.id,
        },
        key(),
      ),
      'ITEM_CHANGED',
    );
    expect(await unitsByStatus(env, item.id)).toEqual({ WITH_CENTRAL_MANAGER: 15, IN_TRANSIT: 5 });
  });

  it('refuses a request from another lab, a declined request, a stale version and a note over 500 characters', async () => {
    const { item, allocation } = await createStock(env, 'Arduino kit', 10);
    const pick = [{ allocationId: allocation.id, expectedVersion: 1, quantity: 2 }];
    const request = await requestFromLabB(env, item.id, 2);

    // Wrong lab: the request came from Lab B.
    failsWith(
      await shipmentsService.create(
        env.deps,
        env.ctx.cm,
        { toLabId: env.people.labA.id, lines: pick, transferRequestId: request.id },
        key(),
      ),
      'VALIDATION_FAILED',
    );
    // Stale request version.
    failsWith(
      await shipmentsService.create(
        env.deps,
        env.ctx.cm,
        {
          toLabId: env.people.labB.id,
          lines: pick,
          transferRequestId: request.id,
          transferRequestVersion: request.version + 1,
        },
        key(),
      ),
      'ITEM_CHANGED',
    );
    // Note too long.
    failsWith(
      await shipmentsService.create(
        env.deps,
        env.ctx.cm,
        { toLabId: env.people.labB.id, lines: pick, note: 'x'.repeat(501) },
        key(),
      ),
      'VALIDATION_FAILED',
    );
    // Declined request.
    ok(
      await transfersService.decline(
        env.deps,
        env.ctx.cm,
        request.id,
        { expectedVersion: request.version, note: 'Use the spare kits' },
        key(),
      ),
    );
    failsWith(
      await shipmentsService.create(
        env.deps,
        env.ctx.cm,
        { toLabId: env.people.labB.id, lines: pick, transferRequestId: request.id },
        key(),
      ),
      'ITEM_CHANGED',
    );
    // Nothing moved in any refused attempt.
    expect(await unitsByStatus(env, item.id)).toEqual({ WITH_CENTRAL_MANAGER: 10 });
    expect(await env.db.select().from(shipments)).toHaveLength(0);
  });

  it('two concurrent fulfilments of the same request: the first wins, the second is told it changed', async () => {
    const a = await createStock(env, 'Arduino kit', 10);
    const b = await createStock(env, 'Sensor kit', 10);
    const request = await requestFromLabB(env, a.item.id, 3);
    const attempt = (allocationId: string) =>
      shipmentsService.create(
        env.deps,
        env.ctx.cm,
        {
          toLabId: env.people.labB.id,
          lines: [{ allocationId, expectedVersion: 1, quantity: 3 }],
          transferRequestId: request.id,
          transferRequestVersion: request.version,
        },
        key(),
      );
    const results = await Promise.all([attempt(a.allocation.id), attempt(b.allocation.id)]);
    const wins = results.filter((r) => r.ok);
    const losses = results.filter((r) => !r.ok);
    expect(wins).toHaveLength(1);
    expect(losses).toHaveLength(1);
    failsWith(losses[0]!, 'ITEM_CHANGED');
    expect(await env.db.select().from(shipments)).toHaveLength(1);
    const moved =
      (await unitsByStatus(env, a.item.id)).IN_TRANSIT ??
      (await unitsByStatus(env, b.item.id)).IN_TRANSIT;
    expect(moved).toBe(3);
    // The loser's stock is untouched.
    const totals = [await unitsByStatus(env, a.item.id), await unitsByStatus(env, b.item.id)].map(
      (u) => u.WITH_CENTRAL_MANAGER,
    );
    expect(totals.sort()).toEqual([10, 7]);
  });
});

describe('D-029 campus-to-campus transfer with a note, through partial acceptance (test fixtures for LA steps)', () => {
  it('Reserved for transfer → In transit → 18 accepted / 2 flagged, with responsibility and history correct', async () => {
    // 20 units In lab at Lab A (CM ships, Lab A's Lab Associate accepts — fixture step).
    const { item, allocation } = await createStock(env, 'Servo motor', 20);
    const toA = ok(
      await shipmentsService.create(
        env.deps,
        env.ctx.cm,
        {
          toLabId: env.people.labA.id,
          lines: [{ allocationId: allocation.id, expectedVersion: 1, quantity: 20 }],
        },
        key(),
      ),
    );
    ok(
      await shipmentsService.receive(
        env.deps,
        env.ctx.la,
        toA.id,
        {
          expectedVersion: 1,
          lines: [{ shipmentLineId: toA.lines[0]!.id, quantityAccepted: 20, quantityFlagged: 0 }],
        },
        key(),
      ),
    );
    const inLab = (await allocationsOf(env, item.id)).find((a) => a.status === 'IN_LAB')!;

    const holders = await movementReadsService.inLabHolders(env.deps, env.ctx.cm, [item.id]);
    expect(holders).toEqual([
      expect.objectContaining({
        itemId: item.id,
        quantity: 20,
        lab: expect.objectContaining({ id: env.people.labA.id }),
        labAssociate: expect.objectContaining({ id: env.people.la.id }),
      }),
    ]);

    // CM starts the transfer with a note.
    const transfer = ok(
      await transfersService.start(
        env.deps,
        env.ctx.cm,
        {
          fromLabId: env.people.labA.id,
          toLabId: env.people.labB.id,
          lines: [{ allocationId: inLab.id, expectedVersion: inLab.version, quantity: 20 }],
          note: NOTE,
        },
        key(),
      ),
    );
    expect(transfer).toMatchObject({
      kind: 'LAB_TO_LAB',
      state: 'RESERVED',
      senderId: env.people.la.id,
      note: NOTE,
    });
    expect(await unitsByStatus(env, item.id)).toEqual({ RESERVED_FOR_TRANSFER: 20 });
    let all = await allocationsOf(env, item.id);
    expect(all[0]!.responsibleUserId).toBe(env.people.la.id); // supplying LA stays responsible
    let history = await historyFor(env, transfer.id);
    expect(history).toHaveLength(1);
    expect(history[0]!.note).toBe(NOTE);
    const [stored] = await env.db.select().from(shipments).where(eq(shipments.id, transfer.id));
    expect(stored!.note).toBe(NOTE);

    // A Lab Associate of another lab can't ship it; the supplying Lab Associate can (fixture step).
    failsWith(
      await transfersService.ship(
        env.deps,
        env.ctx.la2,
        transfer.id,
        { expectedVersion: 1 },
        key(),
      ),
      'NOT_FOUND',
    );
    ok(
      await transfersService.ship(env.deps, env.ctx.la, transfer.id, { expectedVersion: 1 }, key()),
    );
    expect(await unitsByStatus(env, item.id)).toEqual({ IN_TRANSIT: 20 });
    all = await allocationsOf(env, item.id);
    expect(all[0]!.responsibleUserId).toBe(env.people.la.id);
    history = await historyFor(env, transfer.id);
    expect(history).toHaveLength(2);

    const moving = await movementReadsService.movements(env.deps, env.ctx.cm, { open: true });
    expect(moving.find((m) => m.id === transfer.id)).toMatchObject({
      state: 'IN_TRANSIT',
      sender: { id: env.people.la.id },
      receiver: { id: env.people.la2.id },
    });

    // Receiving Lab Associate accepts 18 and flags 2 as missing (fixture step).
    const result = ok(
      await shipmentsService.receive(
        env.deps,
        env.ctx.la2,
        transfer.id,
        {
          expectedVersion: 2,
          lines: [
            {
              shipmentLineId: transfer.lines[0]!.id,
              quantityAccepted: 18,
              quantityFlagged: 2,
              flagReason: 'MISSING',
              flagNote: 'Box arrived with 18',
            },
          ],
        },
        key(),
      ),
    );
    expect(result).toMatchObject({ accepted: 18, flagged: 2, shipmentCompleted: true });

    all = await allocationsOf(env, item.id);
    const accepted = all.find((a) => a.status === 'IN_LAB')!;
    const flagged = all.find((a) => a.status === 'FLAGGED')!;
    expect(accepted).toMatchObject({
      quantity: 18,
      labId: env.people.labB.id,
      responsibleUserId: env.people.la2.id,
    });
    expect(flagged).toMatchObject({ quantity: 2, responsibleUserId: env.people.la.id });
    expect(all.reduce((s, a) => s + a.quantity, 0)).toBe(20); // total unchanged
    expect(await unitsByStatus(env, item.id)).toEqual({ IN_LAB: 18, FLAGGED: 2 });

    const recorded = await env.db.select().from(problems);
    expect(recorded).toHaveLength(1);
    expect(recorded[0]).toMatchObject({
      source: 'FLAGGED_ON_RECEIPT',
      quantity: 2,
      allocationId: flagged.id,
    });

    // One history line per change: start, ship, accept, flag.
    history = await historyFor(env, transfer.id);
    expect(history).toHaveLength(4);
    expect(history.map((h) => h.eventType).sort()).toEqual([
      'ACCEPTED',
      'FLAGGED',
      'TRANSFER_SHIPPED',
      'TRANSFER_STARTED',
    ]);

    // The completed movement reports what was accepted and flagged.
    const [done] = await movementReadsService.movements(env.deps, env.ctx.cm, {
      ids: [transfer.id],
    });
    expect(done).toMatchObject({
      state: 'COMPLETED',
      units: 20,
      unitsAccepted: 18,
      unitsFlagged: 2,
    });
    expect(
      (await movementReadsService.movements(env.deps, env.ctx.cm, { open: true })).some(
        (m) => m.id === transfer.id,
      ),
    ).toBe(false);
  });

  it('movement reads are Central Manager reads: a Lab Associate sees no cross-lab movements', async () => {
    expect(await movementReadsService.movements(env.deps, env.ctx.la, { open: true })).toEqual([]);
    await expect(
      movementReadsService.centralAvailability(env.deps, env.ctx.la, []),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
