import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { alerts, transferRequests } from '@/server/db/schema';
import { shipmentsService, transfersService } from '@/server/services';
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

/** Puts `quantity` units In lab at Lab A (shipped by the CM, accepted by Lab A's Lab Associate). */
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
  const inLab = (await allocationsOf(e, item.id)).find((a) => a.status === 'IN_LAB')!;
  return { item, inLab };
}

describe('transfers', () => {
  it('full path: request → go ahead → reserved → shipped → accepted, with responsibility moving only on acceptance', async () => {
    const { item, inLab } = await stockInLabA(env, 'Robot arm', 6);
    // Lab B's Lab Associate asks (shared operation); the CM is alerted.
    const request = ok(
      await transfersService.createRequest(
        env.deps,
        env.ctx.la2,
        { lines: [{ description: 'Robot arm', itemId: item.id, quantity: 2 }], reason: 'Workshop' },
        key(),
      ),
    );
    expect(request).toMatchObject({ state: 'WAITING', labId: env.people.labB.id });
    const cmAlerts = (await env.db.select().from(alerts)).filter(
      (a) => a.recipientId === env.people.cm.id,
    );
    expect(cmAlerts.map((a) => a.type)).toContain('TRANSFER_REQUESTED');

    const pending = await transfersService.listRequests(env.deps, env.ctx.cm, { state: 'WAITING' });
    expect(pending.data[0]).toMatchObject({
      id: request.id,
      lab: { name: 'Lab B' },
      requestedBy: { name: 'Test LA B' },
    });

    const transfer = ok(
      await transfersService.start(
        env.deps,
        env.ctx.cm,
        {
          fromLabId: env.people.labA.id,
          toLabId: env.people.labB.id,
          transferRequestId: request.id,
          transferRequestVersion: 1,
          lines: [{ allocationId: inLab.id, expectedVersion: inLab.version, quantity: 2 }],
        },
        key(),
      ),
    );
    expect(transfer).toMatchObject({
      kind: 'LAB_TO_LAB',
      state: 'RESERVED',
      senderId: env.people.la.id,
    });
    expect(await unitsByStatus(env, item.id)).toEqual({ IN_LAB: 4, RESERVED_FOR_TRANSFER: 2 });
    const [decided] = await env.db.select().from(transferRequests);
    expect(decided).toMatchObject({ state: 'ACTIONED', resultingShipmentId: transfer.id });

    // Only the supplying Lab Associate can ship it.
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
    const shipped = ok(
      await transfersService.ship(env.deps, env.ctx.la, transfer.id, { expectedVersion: 1 }, key()),
    );
    expect(shipped.state).toBe('IN_TRANSIT');
    const moving = (await allocationsOf(env, item.id)).find((a) => a.status === 'IN_TRANSIT')!;
    expect(moving.responsibleUserId).toBe(env.people.la.id); // sender stays responsible
    const la2Alerts = (await env.db.select().from(alerts)).filter(
      (a) => a.recipientId === env.people.la2.id,
    );
    expect(la2Alerts.map((a) => a.type)).toContain('TRANSFER_SHIPPED');

    // The receiving Lab Associate accepts through the shared receipt service.
    ok(
      await shipmentsService.receive(
        env.deps,
        env.ctx.la2,
        transfer.id,
        {
          expectedVersion: 2,
          lines: [
            { shipmentLineId: transfer.lines[0]!.id, quantityAccepted: 2, quantityFlagged: 0 },
          ],
        },
        key(),
      ),
    );
    const final = await allocationsOf(env, item.id);
    expect(final.find((a) => a.labId === env.people.labB.id)).toMatchObject({
      status: 'IN_LAB',
      quantity: 2,
      responsibleUserId: env.people.la2.id,
    });
  });

  it('a reserved transfer cannot be received before it is shipped', async () => {
    const { inLab } = await stockInLabA(env, 'Sensor kit', 2);
    const t = ok(
      await transfersService.start(
        env.deps,
        env.ctx.cm,
        {
          fromLabId: env.people.labA.id,
          toLabId: env.people.labB.id,
          lines: [{ allocationId: inLab.id, expectedVersion: inLab.version, quantity: 2 }],
        },
        key(),
      ),
    );
    failsWith(
      await shipmentsService.receive(
        env.deps,
        env.ctx.la2,
        t.id,
        {
          expectedVersion: 1,
          lines: [{ shipmentLineId: t.lines[0]!.id, quantityAccepted: 2, quantityFlagged: 0 }],
        },
        key(),
      ),
      'TRANSITION_NOT_ALLOWED',
    );
  });

  it('declining needs a note; the first decision wins', async () => {
    const request = ok(
      await transfersService.createRequest(
        env.deps,
        env.ctx.la2,
        { lines: [{ description: 'Wires', quantity: 10 }], reason: 'Short' },
        key(),
      ),
    );
    failsWith(
      await transfersService.decline(
        env.deps,
        env.ctx.cm,
        request.id,
        { expectedVersion: 1, note: '  ' },
        key(),
      ),
      'NOTE_REQUIRED',
    );
    const declined = ok(
      await transfersService.decline(
        env.deps,
        env.ctx.cm,
        request.id,
        { expectedVersion: 1, note: 'No spare stock' },
        key(),
      ),
    );
    expect(declined).toMatchObject({ state: 'DECLINED', decisionNote: 'No spare stock' });
    failsWith(
      await transfersService.decline(
        env.deps,
        env.ctx.cm,
        request.id,
        { expectedVersion: 2, note: 'Again' },
        key(),
      ),
      'ITEM_CHANGED',
    );
    failsWith(
      await transfersService.decline(
        env.deps,
        env.ctx.la2,
        request.id,
        { expectedVersion: 2, note: 'x' },
        key(),
      ),
      'FORBIDDEN',
    );
  });

  it('student-held or student-reserved items can never be transferred', async () => {
    const { item, inLab } = await stockInLabA(env, 'Microscope', 3);
    const reserved = await lendToStudent(env, inLab.id, 1, 'RESERVED_FOR_STUDENT');
    const err = failsWith(
      await transfersService.start(
        env.deps,
        env.ctx.cm,
        {
          fromLabId: env.people.labA.id,
          toLabId: env.people.labB.id,
          lines: [{ allocationId: reserved.id, expectedVersion: reserved.version, quantity: 1 }],
        },
        key(),
      ),
      'ITEM_WITH_STUDENT',
    )!;
    expect(err.message).toMatch(/Reserved for student/);
    const [remaining] = (await allocationsOf(env, item.id)).filter((a) => a.status === 'IN_LAB');
    const held = await lendToStudent(env, remaining!.id, 1, 'WITH_STUDENT');
    failsWith(
      await transfersService.start(
        env.deps,
        env.ctx.cm,
        {
          fromLabId: env.people.labA.id,
          toLabId: env.people.labB.id,
          lines: [{ allocationId: held.id, expectedVersion: held.version, quantity: 1 }],
        },
        key(),
      ),
      'ITEM_WITH_STUDENT',
    );
    expect(await unitsByStatus(env, item.id)).toEqual({
      IN_LAB: 1,
      RESERVED_FOR_STUDENT: 1,
      WITH_STUDENT: 1,
    });
  });

  it('simultaneous reservations of the same stock: the first wins, the second is told it changed', async () => {
    const { item, inLab } = await stockInLabA(env, 'Gripper', 4);
    const pick = { allocationId: inLab.id, expectedVersion: inLab.version, quantity: 3 };
    ok(
      await transfersService.start(
        env.deps,
        env.ctx.cm,
        { fromLabId: env.people.labA.id, toLabId: env.people.labB.id, lines: [pick] },
        key(),
      ),
    );
    failsWith(
      await transfersService.start(
        env.deps,
        env.ctx.cm,
        { fromLabId: env.people.labA.id, toLabId: env.people.labB.id, lines: [pick] },
        key(),
      ),
      'ITEM_CHANGED',
    );
    expect(await unitsByStatus(env, item.id)).toEqual({ IN_LAB: 1, RESERVED_FOR_TRANSFER: 3 });
  });

  it('refuses picks that are not at the supplying lab, and a request sent to the wrong lab', async () => {
    const { inLab } = await stockInLabA(env, 'Board', 2);
    failsWith(
      await transfersService.start(
        env.deps,
        env.ctx.cm,
        {
          fromLabId: env.people.labB.id,
          toLabId: env.people.labA.id,
          lines: [{ allocationId: inLab.id, expectedVersion: inLab.version, quantity: 1 }],
        },
        key(),
      ),
      'NOT_FOUND',
    );
    const request = ok(
      await transfersService.createRequest(
        env.deps,
        env.ctx.la,
        { lines: [{ description: 'x', quantity: 1 }], reason: 'y' },
        key(),
      ),
    );
    failsWith(
      await transfersService.start(
        env.deps,
        env.ctx.cm,
        {
          fromLabId: env.people.labA.id,
          toLabId: env.people.labB.id,
          transferRequestId: request.id,
          lines: [{ allocationId: inLab.id, expectedVersion: inLab.version, quantity: 1 }],
        },
        key(),
      ),
      'VALIDATION_FAILED',
    );
  });
});
