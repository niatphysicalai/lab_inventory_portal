/**
 * D-030 Central Manager requests to a campus, and Lab Manager movement steps (incoming receipt, transfer ship).
 * Every role's step runs through the SAME shared services with that role's own AuthContext — no role switching.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { historyLines, labs, problems, shipments } from '@/server/db/schema';
import { shipmentsService, transfersService } from '@/server/services';
import { centralRequestsService } from '@/server/services/movement/central-requests-service';
import { movementReadsService } from '@/server/services/movement/movement-reads-service';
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

vi.setConfig({ testTimeout: 30_000 });

let env: Env;
beforeEach(async () => {
  env = await setup();
}, 60_000);
afterEach(async () => {
  await env.close();
}, 60_000);

/** Puts `quantity` units In lab at Lab A (or B) through the real CM send and LM accept steps. */
async function stockInLab(e: Env, name: string, quantity: number, lab: 'A' | 'B' = 'A') {
  const { item, allocation } = await createStock(e, name, quantity);
  const toLab = lab === 'A' ? e.people.labA : e.people.labB;
  const sent = ok(
    await shipmentsService.create(
      e.deps,
      e.ctx.cm,
      { toLabId: toLab.id, lines: [{ allocationId: allocation.id, expectedVersion: 1, quantity }] },
      key(),
    ),
  );
  ok(
    await shipmentsService.receive(
      e.deps,
      lab === 'A' ? e.ctx.la : e.ctx.la2,
      sent.id,
      {
        expectedVersion: sent.version,
        lines: [
          { shipmentLineId: sent.lines[0]!.id, quantityAccepted: quantity, quantityFlagged: 0 },
        ],
      },
      key(),
    ),
  );
  const inLab = (await allocationsOf(e, item.id)).find((a) => a.status === 'IN_LAB')!;
  return { item, inLab };
}

async function ask(e: Env, itemId: string, quantity: number, labId = e.people.labA.id) {
  return ok(
    await centralRequestsService.create(
      e.deps,
      e.ctx.cm,
      {
        labId,
        lines: [{ itemId, quantity }],
        reason: 'Restocking the Central Store for a new campus.',
        instructions: 'Pack sensors in anti-static bags.',
      },
      key(),
    ),
  );
}

const historyOf = (e: Env, itemId: string) =>
  e.db.select().from(historyLines).where(eq(historyLines.itemId, itemId));

describe('D-030 Example 3: the Central Manager asks Lab A for 10 sensors', () => {
  it('ask → prepare → ship → CM accepts 8 and flags 2, one history line per change, totals unchanged', async () => {
    const { item, inLab } = await stockInLab(env, 'Ultrasonic sensor', 12);
    const before = (await historyOf(env, item.id)).length;

    const request = await ask(env, item.id, 10);
    expect(request.state).toBe('WAITING');
    // Asking moves nothing.
    expect(await unitsByStatus(env, item.id)).toEqual({ IN_LAB: 12 });
    expect((await historyOf(env, item.id)).length).toBe(before);

    // The Lab Manager sees it (own campus only) with the reason and instructions.
    const listed = await centralRequestsService.list(env.deps, env.ctx.la, { state: 'WAITING' });
    expect(listed.data.map((r) => r.id)).toEqual([request.id]);
    expect(listed.data[0]).toMatchObject({
      requestedUnits: 10,
      instructions: 'Pack sensors in anti-static bags.',
      labManager: { id: env.people.la.id },
    });

    // Prepare: In lab → Reserved for transfer, the Lab Manager stays responsible.
    const prepared = ok(
      await centralRequestsService.prepare(
        env.deps,
        env.ctx.la,
        request.id,
        {
          expectedVersion: request.version,
          picks: [{ allocationId: inLab.id, expectedVersion: inLab.version, quantity: 10 }],
        },
        key(),
      ),
    );
    expect(prepared.shortfall).toBe(false);
    expect(prepared.shipment).toMatchObject({
      kind: 'LAB_TO_CENTRAL',
      state: 'RESERVED',
      fromLabId: env.people.labA.id,
      toLabId: null,
      senderId: env.people.la.id,
    });
    expect(await unitsByStatus(env, item.id)).toEqual({ IN_LAB: 2, RESERVED_FOR_TRANSFER: 10 });
    const reserved = (await allocationsOf(env, item.id)).find(
      (a) => a.status === 'RESERVED_FOR_TRANSFER',
    )!;
    expect(reserved).toMatchObject({
      responsibleUserId: env.people.la.id,
      labId: env.people.labA.id,
      destinationLabId: null,
      shipmentId: prepared.shipment.id,
    });
    const [stored] = await env.db
      .select()
      .from(shipments)
      .where(eq(shipments.id, prepared.shipment.id));
    expect(stored!.centralRequestId).toBe(request.id);
    const actioned = await centralRequestsService.get(env.deps, env.ctx.cm, request.id);
    expect(actioned).toMatchObject({
      state: 'ACTIONED',
      resultingShipmentId: prepared.shipment.id,
      shortfallNote: null,
      actionedBy: { id: env.people.la.id },
    });

    // Ship: Reserved for transfer → In transit, still the Lab Manager's responsibility.
    const shipped = ok(
      await centralRequestsService.ship(
        env.deps,
        env.ctx.la,
        prepared.shipment.id,
        { expectedVersion: prepared.shipment.version },
        key(),
      ),
    );
    expect(shipped.state).toBe('IN_TRANSIT');
    const moving = (await allocationsOf(env, item.id)).find((a) => a.status === 'IN_TRANSIT')!;
    expect(moving).toMatchObject({ responsibleUserId: env.people.la.id, quantity: 10 });

    // It appears in the Central Manager's Incoming.
    const incoming = await shipmentsService.list(env.deps, env.ctx.cm, {
      kind: 'LAB_TO_CENTRAL',
      state: 'IN_TRANSIT',
    });
    expect(incoming.data.map((s) => s.id)).toEqual([shipped.id]);
    expect(incoming.data[0]!.centralRequestId).toBe(request.id);
    expect(await movementReadsService.incomingForCentralCount(env.deps, env.ctx.cm)).toBe(1);

    // CM accepts 8 and flags 2 (Missing) through the shared receipt service.
    const line = shipped.lines[0]!;
    const received = ok(
      await shipmentsService.receive(
        env.deps,
        env.ctx.cm,
        shipped.id,
        {
          expectedVersion: shipped.version,
          lines: [
            {
              shipmentLineId: line.id,
              quantityAccepted: 8,
              quantityFlagged: 2,
              flagReason: 'MISSING',
              flagNote: 'Only 8 sensors were in the box.',
            },
          ],
        },
        key(),
      ),
    );
    expect(received).toMatchObject({ accepted: 8, flagged: 2, shipmentCompleted: true });
    expect(received.lab?.lifecycle).toBe('ACTIVE'); // ordinary requests never touch the lab lifecycle

    expect(await unitsByStatus(env, item.id)).toEqual({
      IN_LAB: 2,
      WITH_CENTRAL_MANAGER: 8,
      FLAGGED: 2,
    });
    const after = await allocationsOf(env, item.id);
    expect(after.find((a) => a.status === 'WITH_CENTRAL_MANAGER')).toMatchObject({
      responsibleUserId: env.people.cm.id,
      labId: null,
    });
    expect(after.find((a) => a.status === 'FLAGGED')).toMatchObject({
      responsibleUserId: env.people.la.id, // the sender stays responsible
    });
    const [problem] = await env.db.select().from(problems).where(eq(problems.itemId, item.id));
    expect(problem).toMatchObject({
      source: 'FLAGGED_ON_RECEIPT',
      labId: env.people.labA.id,
      quantity: 2,
    });
    expect(await movementReadsService.incomingForCentralCount(env.deps, env.ctx.cm)).toBe(0);

    // Exactly one permanent history line per change: prepare, ship, accept, flag.
    const lines = (await historyOf(env, item.id)).slice(before);
    expect(lines.map((h) => h.eventType).sort()).toEqual(
      ['ACCEPTED', 'FLAGGED', 'PREPARED_FOR_CENTRAL', 'SHIPPED_TO_CENTRAL'].sort(),
    );
    expect(lines.every((h) => h.shipmentId === shipped.id)).toBe(true);
    const shipmentHistory = await movementReadsService.shipmentHistory(
      env.deps,
      env.ctx.la,
      shipped.id,
    );
    expect(shipmentHistory).toHaveLength(4);

    // The item's total is unchanged.
    const totals = await unitsByStatus(env, item.id);
    expect(Object.values(totals).reduce((a, b) => a + (b ?? 0), 0)).toBe(12);
  });
});

describe('D-030 shortfall, scope, concurrency and pick rules', () => {
  it('fewer units than asked need a note; the request closes as partly sent', async () => {
    const { item, inLab } = await stockInLab(env, 'Servo motor', 6);
    const request = await ask(env, item.id, 10);
    const picks = [{ allocationId: inLab.id, expectedVersion: inLab.version, quantity: 6 }];

    failsWith(
      await centralRequestsService.prepare(
        env.deps,
        env.ctx.la,
        request.id,
        { expectedVersion: request.version, picks },
        key(),
      ),
      'NOTE_REQUIRED',
    );
    expect(await unitsByStatus(env, item.id)).toEqual({ IN_LAB: 6 });

    const prepared = ok(
      await centralRequestsService.prepare(
        env.deps,
        env.ctx.la,
        request.id,
        {
          expectedVersion: request.version,
          picks,
          shortfallNote: 'Four are lent to students this week.',
        },
        key(),
      ),
    );
    expect(prepared.shortfall).toBe(true);
    const view = await centralRequestsService.get(env.deps, env.ctx.cm, request.id);
    expect(view).toMatchObject({
      state: 'ACTIONED',
      shortfallNote: 'Four are lent to students this week.',
    });
    expect(await unitsByStatus(env, item.id)).toEqual({ RESERVED_FOR_TRANSFER: 6 });

    // More than asked is refused.
    const { item: other, inLab: otherAlloc } = await stockInLab(env, 'IR sensor', 5);
    const small = await ask(env, other.id, 2);
    failsWith(
      await centralRequestsService.prepare(
        env.deps,
        env.ctx.la,
        small.id,
        {
          expectedVersion: small.version,
          picks: [
            { allocationId: otherAlloc.id, expectedVersion: otherAlloc.version, quantity: 3 },
          ],
        },
        key(),
      ),
      'VALIDATION_FAILED',
    );
  });

  it('a Lab Manager of another campus cannot see, prepare or ship; the CM cannot prepare', async () => {
    const { item, inLab } = await stockInLab(env, 'Motor driver', 4);
    const request = await ask(env, item.id, 4);
    const input = {
      expectedVersion: request.version,
      picks: [{ allocationId: inLab.id, expectedVersion: inLab.version, quantity: 4 }],
    };

    expect(await centralRequestsService.get(env.deps, env.ctx.la2, request.id)).toBeNull();
    expect((await centralRequestsService.list(env.deps, env.ctx.la2, {})).data).toEqual([]);
    expect(
      (await centralRequestsService.list(env.deps, env.ctx.la2, { labId: env.people.labA.id }))
        .data,
    ).toEqual([]);
    failsWith(
      await centralRequestsService.prepare(env.deps, env.ctx.la2, request.id, input, key()),
      'NOT_FOUND',
    );
    failsWith(
      await centralRequestsService.prepare(env.deps, env.ctx.cm, request.id, input, key()),
      'FORBIDDEN',
    );
    failsWith(
      await centralRequestsService.create(
        env.deps,
        env.ctx.la,
        { labId: env.people.labA.id, lines: [{ itemId: item.id, quantity: 1 }], reason: 'x' },
        key(),
      ),
      'FORBIDDEN',
    );
    // A Lab Manager can't read another campus's In lab stock.
    await expect(
      centralRequestsService.inLabStock(env.deps, env.ctx.la2, env.people.labA.id),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    const prepared = ok(
      await centralRequestsService.prepare(env.deps, env.ctx.la, request.id, input, key()),
    );
    failsWith(
      await centralRequestsService.ship(
        env.deps,
        env.ctx.la2,
        prepared.shipment.id,
        { expectedVersion: prepared.shipment.version },
        key(),
      ),
      'NOT_FOUND',
    );
    expect(
      await movementReadsService.shipmentHistory(env.deps, env.ctx.la2, prepared.shipment.id),
    ).toEqual([]);
    expect(await unitsByStatus(env, item.id)).toEqual({ RESERVED_FOR_TRANSFER: 4 });
  });

  it('double prepare and double ship: the first action wins, the second moves nothing', async () => {
    const { item, inLab } = await stockInLab(env, 'ESP32', 8);
    const request = await ask(env, item.id, 3);
    const first = ok(
      await centralRequestsService.prepare(
        env.deps,
        env.ctx.la,
        request.id,
        {
          expectedVersion: request.version,
          picks: [{ allocationId: inLab.id, expectedVersion: inLab.version, quantity: 3 }],
        },
        key(),
      ),
    );
    const rest = (await allocationsOf(env, item.id)).find((a) => a.status === 'IN_LAB')!;
    failsWith(
      await centralRequestsService.prepare(
        env.deps,
        env.ctx.la,
        request.id,
        {
          expectedVersion: request.version,
          picks: [{ allocationId: rest.id, expectedVersion: rest.version, quantity: 3 }],
        },
        key(),
      ),
      'ITEM_CHANGED',
    );
    expect(await unitsByStatus(env, item.id)).toEqual({ IN_LAB: 5, RESERVED_FOR_TRANSFER: 3 });

    const shipInput = { expectedVersion: first.shipment.version };
    ok(
      await centralRequestsService.ship(env.deps, env.ctx.la, first.shipment.id, shipInput, key()),
    );
    failsWith(
      await centralRequestsService.ship(env.deps, env.ctx.la, first.shipment.id, shipInput, key()),
      'ITEM_CHANGED',
    );
    const history = await env.db
      .select()
      .from(historyLines)
      .where(eq(historyLines.shipmentId, first.shipment.id));
    expect(history.map((h) => h.eventType).sort()).toEqual([
      'PREPARED_FOR_CENTRAL',
      'SHIPPED_TO_CENTRAL',
    ]);
  });

  it('items with a student, reserved for a student or reserved for a transfer can never be picked', async () => {
    const { item, inLab } = await stockInLab(env, 'Arduino Uno', 10);
    const withStudent = await lendToStudent(env, inLab.id, 2, 'WITH_STUDENT');
    const rest1 = (await allocationsOf(env, item.id)).find((a) => a.status === 'IN_LAB')!;
    const reservedForStudent = await lendToStudent(env, rest1.id, 1, 'RESERVED_FOR_STUDENT');
    const rest2 = (await allocationsOf(env, item.id)).find((a) => a.status === 'IN_LAB')!;
    // Reserve 2 for a transfer to Lab B (CM-initiated, T-07).
    ok(
      await transfersService.start(
        env.deps,
        env.ctx.cm,
        {
          fromLabId: env.people.labA.id,
          toLabId: env.people.labB.id,
          lines: [{ allocationId: rest2.id, expectedVersion: rest2.version, quantity: 2 }],
        },
        key(),
      ),
    );
    const forTransfer = (await allocationsOf(env, item.id)).find(
      (a) => a.status === 'RESERVED_FOR_TRANSFER',
    )!;
    const request = await ask(env, item.id, 5);
    const tryPick = (a: { id: string; version: number; quantity: number }) =>
      centralRequestsService.prepare(
        env.deps,
        env.ctx.la,
        request.id,
        {
          expectedVersion: request.version,
          picks: [{ allocationId: a.id, expectedVersion: a.version, quantity: a.quantity }],
          shortfallNote: 'Short.',
        },
        key(),
      );
    failsWith(await tryPick(withStudent), 'ITEM_WITH_STUDENT');
    failsWith(await tryPick(reservedForStudent), 'ITEM_WITH_STUDENT');
    failsWith(await tryPick(forTransfer), 'TRANSITION_NOT_ALLOWED');
    expect((await centralRequestsService.get(env.deps, env.ctx.la, request.id))!.state).toBe(
      'WAITING',
    );

    // The read for the Prepare step only offers In lab stock.
    const offered = await centralRequestsService.inLabStock(
      env.deps,
      env.ctx.la,
      env.people.labA.id,
      [item.id],
    );
    expect(offered.reduce((n, a) => n + a.quantity, 0)).toBe(5);
  });

  it('create refuses an inactive campus, a campus without a Lab Manager and duplicate items', async () => {
    const { item } = await createStock(env, 'Breadboard', 5);
    await env.db
      .update(labs)
      .set({ labAssociateId: null, version: env.people.labB.version + 1 })
      .where(eq(labs.id, env.people.labB.id));
    failsWith(
      await centralRequestsService.create(
        env.deps,
        env.ctx.cm,
        { labId: env.people.labB.id, lines: [{ itemId: item.id, quantity: 1 }], reason: 'Need' },
        key(),
      ),
      'TRANSITION_NOT_ALLOWED',
    );
    failsWith(
      await centralRequestsService.create(
        env.deps,
        env.ctx.cm,
        {
          labId: env.people.labA.id,
          lines: [
            { itemId: item.id, quantity: 1 },
            { itemId: item.id, quantity: 2 },
          ],
          reason: 'Need',
        },
        key(),
      ),
      'VALIDATION_FAILED',
    );
    failsWith(
      await centralRequestsService.create(
        env.deps,
        env.ctx.cm,
        { labId: env.people.labA.id, lines: [{ itemId: item.id, quantity: 1 }], reason: '  ' },
        key(),
      ),
      'VALIDATION_FAILED',
    );
  });
});

describe('Lab Manager incoming receipt and transfer shipping', () => {
  it('receives one line now (partly flagged) and the other later; the shipment completes after both', async () => {
    const a = await createStock(env, 'Jumper wires', 10);
    const b = await createStock(env, 'Battery 18650', 4);
    const sent = ok(
      await shipmentsService.create(
        env.deps,
        env.ctx.cm,
        {
          toLabId: env.people.labA.id,
          lines: [
            { allocationId: a.allocation.id, expectedVersion: 1, quantity: 10 },
            { allocationId: b.allocation.id, expectedVersion: 1, quantity: 4 },
          ],
          note: 'Two boxes.',
        },
        key(),
      ),
    );
    const lineA = sent.lines.find((l) => l.itemId === a.item.id)!;
    const lineB = sent.lines.find((l) => l.itemId === b.item.id)!;

    // Another campus's Lab Manager cannot receive it.
    failsWith(
      await shipmentsService.receive(
        env.deps,
        env.ctx.la2,
        sent.id,
        {
          expectedVersion: sent.version,
          lines: [{ shipmentLineId: lineA.id, quantityAccepted: 10, quantityFlagged: 0 }],
        },
        key(),
      ),
      'NOT_FOUND',
    );

    const first = ok(
      await shipmentsService.receive(
        env.deps,
        env.ctx.la,
        sent.id,
        {
          expectedVersion: sent.version,
          lines: [
            {
              shipmentLineId: lineA.id,
              quantityAccepted: 9,
              quantityFlagged: 1,
              flagReason: 'DAMAGED',
              flagNote: 'One pack torn open.',
            },
          ],
        },
        key(),
      ),
    );
    expect(first).toMatchObject({ accepted: 9, flagged: 1, shipmentCompleted: false });
    expect(await unitsByStatus(env, a.item.id)).toEqual({ IN_LAB: 9, FLAGGED: 1 });
    expect(await unitsByStatus(env, b.item.id)).toEqual({ IN_TRANSIT: 4 });
    const flagged = (await allocationsOf(env, a.item.id)).find((x) => x.status === 'FLAGGED')!;
    expect(flagged.responsibleUserId).toBe(env.people.cm.id); // the sender stays responsible

    const mid = (await shipmentsService.get(env.deps, env.ctx.la, sent.id))!;
    expect(mid.state).toBe('IN_TRANSIT');
    const done = ok(
      await shipmentsService.receive(
        env.deps,
        env.ctx.la,
        sent.id,
        {
          expectedVersion: mid.version,
          lines: [{ shipmentLineId: lineB.id, quantityAccepted: 4, quantityFlagged: 0 }],
        },
        key(),
      ),
    );
    expect(done.shipmentCompleted).toBe(true);
    expect(await unitsByStatus(env, b.item.id)).toEqual({ IN_LAB: 4 });
  });

  it('Example 1: the supplying Lab Manager ships a transfer and the receiving Lab Manager accepts it', async () => {
    const { item, inLab } = await stockInLab(env, 'DC motor', 6, 'A');
    const request = ok(
      await transfersService.createRequest(
        env.deps,
        env.ctx.la2,
        { lines: [{ description: 'DC motor', itemId: item.id, quantity: 4 }], reason: 'Workshop' },
        key(),
      ),
    );
    const reserved = ok(
      await transfersService.start(
        env.deps,
        env.ctx.cm,
        {
          fromLabId: env.people.labA.id,
          toLabId: env.people.labB.id,
          transferRequestId: request.id,
          lines: [{ allocationId: inLab.id, expectedVersion: inLab.version, quantity: 4 }],
        },
        key(),
      ),
    );
    // Only the supplying campus's Lab Manager can ship it.
    failsWith(
      await transfersService.ship(
        env.deps,
        env.ctx.la2,
        reserved.id,
        { expectedVersion: reserved.version },
        key(),
      ),
      'NOT_FOUND',
    );
    const shipped = ok(
      await transfersService.ship(
        env.deps,
        env.ctx.la,
        reserved.id,
        { expectedVersion: reserved.version },
        key(),
      ),
    );
    expect(shipped.state).toBe('IN_TRANSIT');
    expect(
      (await allocationsOf(env, item.id)).find((a) => a.status === 'IN_TRANSIT')!.responsibleUserId,
    ).toBe(env.people.la.id);

    // It shows in Lab B's incoming list.
    const incoming = await shipmentsService.list(env.deps, env.ctx.la2, {
      direction: 'INCOMING',
      state: 'IN_TRANSIT',
    });
    expect(incoming.data.map((s) => s.id)).toEqual([shipped.id]);

    ok(
      await shipmentsService.receive(
        env.deps,
        env.ctx.la2,
        shipped.id,
        {
          expectedVersion: shipped.version,
          lines: [
            { shipmentLineId: shipped.lines[0]!.id, quantityAccepted: 4, quantityFlagged: 0 },
          ],
        },
        key(),
      ),
    );
    const atB = (await allocationsOf(env, item.id)).filter(
      (a) => a.status === 'IN_LAB' && a.labId === env.people.labB.id,
    );
    expect(atB.reduce((n, a) => n + a.quantity, 0)).toBe(4);
    expect(atB[0]!.responsibleUserId).toBe(env.people.la2.id);
    expect(await unitsByStatus(env, item.id)).toEqual({ IN_LAB: 6 });
  });
});
