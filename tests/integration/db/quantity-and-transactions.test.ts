import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { allocations, shipments } from '@/server/db/schema';
import {
  allocationsRepository,
  ConflictError,
  historyRepository,
  idempotencyRepository,
  itemsRepository,
  QuantityError,
  shipmentsRepository,
  transferRequestsRepository,
} from '@/server/repositories';
import { createTestDb, type TestDb } from '../../fixtures/test-db';
import { expectDbError, insertActors, type Actors } from '../../fixtures/db-actors';

let db: TestDb;
let close: () => Promise<void>;
let a: Actors;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  a = await insertActors(db);
}, 60_000);
afterAll(() => close());

const atCentral = (cmId: string) => ({
  status: 'WITH_CENTRAL_MANAGER' as const,
  responsibleUserId: cmId,
  labId: null,
  destinationLabId: null,
  shipmentId: null,
  studentRequestId: null,
  studentId: null,
});

async function createSensors(total: number) {
  return db.transaction((tx) =>
    itemsRepository.insertWithAllocation(
      tx,
      {
        name: `Sensor ${randomUUID().slice(0, 6)}`,
        unitCostPaise: 12000,
        serialOrTag: null,
        totalQuantity: total,
        createdById: a.cm.id,
      },
      atCentral(a.cm.id),
    ),
  );
}

/** Ships `qty` from a central allocation to Lab A in one transaction (shipment + split + line + history). */
async function ship(allocationId: string, expectedVersion: number, qty: number) {
  return db.transaction(async (tx) => {
    const correlationId = randomUUID();
    const { shipment } = await shipmentsRepository.insert(
      tx,
      {
        kind: 'CENTRAL_TO_LAB',
        state: 'IN_TRANSIT',
        toLabId: a.labA.id,
        createdById: a.cm.id,
        senderId: a.cm.id,
        shippedAt: new Date(),
      },
      [],
    );
    const { moved } = await allocationsRepository.moveQuantity(tx, {
      allocationId,
      expectedVersion,
      quantity: qty,
      to: {
        status: 'IN_TRANSIT',
        responsibleUserId: a.cm.id,
        labId: null,
        destinationLabId: a.labA.id,
        shipmentId: shipment.id,
        studentRequestId: null,
        studentId: null,
      },
    });
    const lines = await shipmentsRepository.addLines(tx, shipment.id, [
      { itemId: moved.itemId, allocationId: moved.id, quantitySent: qty },
    ]);
    await historyRepository.append(tx, [
      {
        eventType: 'SHIPMENT_SENT',
        actorId: a.cm.id,
        itemId: moved.itemId,
        allocationId: moved.id,
        quantity: qty,
        fromStatus: 'WITH_CENTRAL_MANAGER',
        toStatus: 'IN_TRANSIT',
        fromResponsibleId: a.cm.id,
        toResponsibleId: a.cm.id,
        toLabId: a.labA.id,
        shipmentId: shipment.id,
        correlationId,
      },
    ]);
    return { moved, line: lines[0]! };
  });
}

describe('quantity conservation — the PRD worked example', () => {
  it('100 sensors → ship 30 → accept 25, flag 5: every unit accounted for, right status and holder', async () => {
    const { item, allocation } = await createSensors(100);

    const { moved: inTransit, line } = await ship(allocation.id, allocation.version, 30);
    expect(await allocationsRepository.quantitiesByStatus(db, item.id)).toEqual({
      WITH_CENTRAL_MANAGER: 70,
      IN_TRANSIT: 30,
    });
    expect(inTransit.responsibleUserId).toBe(a.cm.id); // the sender stays responsible until acceptance

    await db.transaction(async (tx) => {
      const correlationId = randomUUID();
      const accepted = await allocationsRepository.moveQuantity(tx, {
        allocationId: inTransit.id,
        expectedVersion: inTransit.version,
        quantity: 25,
        to: {
          status: 'IN_LAB',
          responsibleUserId: a.la.id,
          labId: a.labA.id,
          destinationLabId: null,
          shipmentId: null,
          studentRequestId: null,
          studentId: null,
        },
      });
      const flagged = await allocationsRepository.moveQuantity(tx, {
        allocationId: inTransit.id,
        expectedVersion: accepted.remainder!.version,
        quantity: 5,
        to: {
          status: 'FLAGGED',
          responsibleUserId: a.cm.id,
          labId: a.labA.id,
          destinationLabId: null,
          shipmentId: null,
          studentRequestId: null,
          studentId: null,
        },
      });
      await shipmentsRepository.recordLineReceipt(tx, line.id, {
        quantityAccepted: 25,
        quantityFlagged: 5,
        receivedById: a.la.id,
        flagReason: 'MISSING',
        flagNote: 'Only 25 arrived',
      });
      await historyRepository.append(tx, [
        {
          eventType: 'ACCEPTED',
          actorId: a.la.id,
          itemId: item.id,
          allocationId: accepted.moved.id,
          quantity: 25,
          fromStatus: 'IN_TRANSIT',
          toStatus: 'IN_LAB',
          fromResponsibleId: a.cm.id,
          toResponsibleId: a.la.id,
          toLabId: a.labA.id,
          correlationId,
        },
        {
          eventType: 'FLAGGED',
          actorId: a.la.id,
          itemId: item.id,
          allocationId: flagged.moved.id,
          quantity: 5,
          fromStatus: 'IN_TRANSIT',
          toStatus: 'FLAGGED',
          fromResponsibleId: a.cm.id,
          toResponsibleId: a.cm.id,
          toLabId: a.labA.id,
          correlationId,
        },
      ]);
    });

    expect(await allocationsRepository.quantitiesByStatus(db, item.id)).toEqual({
      WITH_CENTRAL_MANAGER: 70,
      IN_LAB: 25,
      FLAGGED: 5,
    });
    const rows = await allocationsRepository.listByItem(db, item.id);
    expect(rows.reduce((s, r) => s + r.quantity, 0)).toBe(100);
    expect(rows.find((r) => r.status === 'IN_LAB')?.responsibleUserId).toBe(a.la.id);
    expect(rows.find((r) => r.status === 'FLAGGED')?.responsibleUserId).toBe(a.cm.id);
    expect(rows.find((r) => r.status === 'WITH_CENTRAL_MANAGER')?.responsibleUserId).toBe(a.cm.id);
    expect((await historyRepository.listByItem(db, item.id, { page: 1, pageSize: 10 })).total).toBe(
      3,
    );
  });

  it('refuses at commit any transaction that creates or loses units', async () => {
    const { allocation } = await createSensors(10);
    await expectDbError(
      db.transaction(async (tx) => {
        await tx
          .update(allocations)
          .set({ quantity: 9, version: allocation.version + 1 })
          .where(eq(allocations.id, allocation.id));
      }),
      '23514',
      'QUANTITY_NOT_CONSERVED',
    );
    expect((await allocationsRepository.findById(db, allocation.id))?.quantity).toBe(10);
  });

  it('refuses to move more than is available or a non-positive quantity', async () => {
    const { allocation } = await createSensors(5);
    await expect(
      db.transaction((tx) =>
        allocationsRepository.moveQuantity(tx, {
          allocationId: allocation.id,
          expectedVersion: allocation.version,
          quantity: 6,
          to: atCentral(a.cm.id),
        }),
      ),
    ).rejects.toBeInstanceOf(QuantityError);
    await expect(
      db.transaction((tx) =>
        allocationsRepository.moveQuantity(tx, {
          allocationId: allocation.id,
          expectedVersion: allocation.version,
          quantity: 0,
          to: atCentral(a.cm.id),
        }),
      ),
    ).rejects.toBeInstanceOf(QuantityError);
  });
});

describe('transactions and rollback', () => {
  it('leaves nothing behind when a shipment fails half-way', async () => {
    const { item, allocation } = await createSensors(20);
    const before = (await db.select().from(shipments)).length;
    await expect(
      db.transaction(async (tx) => {
        await shipmentsRepository.insert(
          tx,
          {
            kind: 'CENTRAL_TO_LAB',
            state: 'IN_TRANSIT',
            toLabId: a.labA.id,
            createdById: a.cm.id,
            senderId: a.cm.id,
            shippedAt: new Date(),
          },
          [],
        );
        await allocationsRepository.moveQuantity(tx, {
          allocationId: allocation.id,
          expectedVersion: allocation.version,
          quantity: 5,
          to: {
            status: 'IN_TRANSIT',
            responsibleUserId: a.cm.id,
            labId: null,
            destinationLabId: a.labA.id,
            shipmentId: null,
            studentRequestId: null,
            studentId: null,
          },
        });
        throw new Error('simulated failure after the split');
      }),
    ).rejects.toThrow('simulated failure');
    expect((await db.select().from(shipments)).length).toBe(before);
    expect(await allocationsRepository.quantitiesByStatus(db, item.id)).toEqual({
      WITH_CENTRAL_MANAGER: 20,
    });
  });
});

describe('concurrent operations — first valid action wins', () => {
  it('two commands with the same expected version: exactly one succeeds, the other gets ITEM_CHANGED', async () => {
    const { item, allocation } = await createSensors(50);
    const results = await Promise.allSettled([
      ship(allocation.id, allocation.version, 10),
      ship(allocation.id, allocation.version, 15),
    ]);
    const ok = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter((r) => r.status === 'rejected');
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect((failed[0] as PromiseRejectedResult).reason).toBeInstanceOf(ConflictError);
    const units = await allocationsRepository.quantitiesByStatus(db, item.id);
    expect((units.WITH_CENTRAL_MANAGER ?? 0) + (units.IN_TRANSIT ?? 0)).toBe(50);
  });

  it('a shipment line can be received only once', async () => {
    const { allocation } = await createSensors(4);
    const { line } = await ship(allocation.id, allocation.version, 4);
    await db.transaction((tx) =>
      shipmentsRepository.recordLineReceipt(tx, line.id, {
        quantityAccepted: 4,
        quantityFlagged: 0,
        receivedById: a.la.id,
      }),
    );
    await expect(
      db.transaction((tx) =>
        shipmentsRepository.recordLineReceipt(tx, line.id, {
          quantityAccepted: 4,
          quantityFlagged: 0,
          receivedById: a.la.id,
        }),
      ),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('a transfer request is decided only once', async () => {
    const request = await db.transaction((tx) =>
      transferRequestsRepository.insert(
        tx,
        { labId: a.labB.id, requestedById: a.la2.id, reason: 'Workshop' },
        [{ description: 'Sensors', quantity: 5 }],
      ),
    );
    await db.transaction((tx) =>
      transferRequestsRepository.decide(tx, request.id, request.version, {
        state: 'DECLINED',
        decidedById: a.cm.id,
        decisionNote: 'None spare',
      }),
    );
    await expect(
      db.transaction((tx) =>
        transferRequestsRepository.decide(tx, request.id, request.version, {
          state: 'ACTIONED',
          decidedById: a.cm.id,
        }),
      ),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('staff reassignment moves responsibility with a version check', async () => {
    const { allocation } = await createSensors(3);
    const { moved } = await db.transaction((tx) =>
      allocationsRepository.moveQuantity(tx, {
        allocationId: allocation.id,
        expectedVersion: allocation.version,
        quantity: 3,
        to: {
          status: 'IN_LAB',
          responsibleUserId: a.la.id,
          labId: a.labA.id,
          destinationLabId: null,
          shipmentId: null,
          studentRequestId: null,
          studentId: null,
        },
      }),
    );
    const [reassigned] = await db.transaction((tx) =>
      allocationsRepository.reassignResponsibility(
        tx,
        [{ allocationId: moved.id, expectedVersion: moved.version }],
        a.la2.id,
      ),
    );
    expect(reassigned?.responsibleUserId).toBe(a.la2.id);
    await expect(
      db.transaction((tx) =>
        allocationsRepository.reassignResponsibility(
          tx,
          [{ allocationId: moved.id, expectedVersion: moved.version }],
          a.la.id,
        ),
      ),
    ).rejects.toBeInstanceOf(ConflictError);
  });
});

describe('duplicate request protection (idempotency keys)', () => {
  it('replays a completed request and rejects the same key with a different body', async () => {
    const key = randomUUID();
    expect(
      await db.transaction((tx) => idempotencyRepository.claim(tx, a.cm.id, key, 'hash-1')),
    ).toEqual({ kind: 'NEW' });
    await db.transaction((tx) =>
      idempotencyRepository.complete(tx, a.cm.id, key, 201, { id: 'x' }),
    );
    expect(
      await db.transaction((tx) => idempotencyRepository.claim(tx, a.cm.id, key, 'hash-1')),
    ).toEqual({ kind: 'REPLAY', status: 201, body: { id: 'x' } });
    expect(
      await db.transaction((tx) => idempotencyRepository.claim(tx, a.cm.id, key, 'hash-2')),
    ).toEqual({ kind: 'MISMATCH' });
  });
});
