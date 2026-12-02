import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  auditLines,
  audits,
  checklistItems,
  checklistVersions,
  historyLines,
  items,
  labs,
  photos,
  problems,
  shipmentLines,
  users,
} from '@/server/db/schema';
import {
  auditsRepository,
  historyRepository,
  itemsRepository,
  photosRepository,
  shipmentsRepository,
} from '@/server/repositories';
import { createTestDb, type TestDb } from '../../fixtures/test-db';
import { expectDbError, insertActors, type Actors } from '../../fixtures/db-actors';

let db: TestDb;
let close: () => Promise<void>;
let a: Actors;
let historyId: string;
let photoId: string;
let itemId: string;
let allocationId: string;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  a = await insertActors(db);
  const { item, allocation } = await db.transaction((tx) =>
    itemsRepository.insertWithAllocation(
      tx,
      {
        name: 'Arm',
        unitCostPaise: 1850000,
        serialOrTag: 'ARM-1',
        totalQuantity: 1,
        createdById: a.cm.id,
      },
      {
        status: 'IN_LAB',
        responsibleUserId: a.la.id,
        labId: a.labA.id,
        destinationLabId: null,
        shipmentId: null,
        studentRequestId: null,
        studentId: null,
      },
    ),
  );
  itemId = item.id;
  allocationId = allocation.id;
  const photo = await photosRepository.insert(db, {
    storageKey: 'photos/2026/12/abc.jpg',
    sha256: 'a'.repeat(64),
    contentType: 'image/jpeg',
    sizeBytes: 1000,
    step: 'HAND_OVER',
    uploadedById: a.la.id,
  });
  photoId = photo.id;
  const [h] = await historyRepository.append(db, [
    {
      eventType: 'STOCK_CREATED',
      actorId: a.cm.id,
      itemId,
      allocationId,
      quantity: 1,
      toStatus: 'IN_LAB',
      toResponsibleId: a.la.id,
      photoId,
      correlationId: randomUUID(),
    },
  ]);
  historyId = h!.id;
  await db.insert(problems).values({
    source: 'AUDIT_MISSING',
    labId: a.labA.id,
    itemId,
    allocationId,
    quantity: 1,
    reportedById: a.la.id,
    historyLineId: historyId,
  });
}, 60_000);
afterAll(() => close());

describe('history and evidence cannot be edited or deleted (FR-20)', () => {
  it('rejects UPDATE and DELETE on history lines', async () => {
    await expectDbError(
      db.update(historyLines).set({ note: 'rewritten' }).where(eq(historyLines.id, historyId)),
      '23001',
      'APPEND_ONLY',
    );
    await expectDbError(
      db.delete(historyLines).where(eq(historyLines.id, historyId)),
      '23001',
      'APPEND_ONLY',
    );
  });

  it('rejects TRUNCATE of history', async () => {
    await expectDbError(db.execute(sql`truncate table history_lines cascade`), '23001');
  });

  it('protects photos, problems and checklist versions', async () => {
    await expectDbError(
      db.update(photos).set({ storageKey: 'photos/other.jpg' }).where(eq(photos.id, photoId)),
      '23001',
    );
    await expectDbError(db.delete(photos).where(eq(photos.id, photoId)), '23001');
    await expectDbError(db.delete(problems), '23001');
    const [v] = await db
      .insert(checklistVersions)
      .values({ effectiveFrom: '2026-01-01', createdById: a.cm.id })
      .returning();
    await db.insert(checklistItems).values({ versionId: v!.id, position: 1, label: 'Lock up' });
    await expectDbError(
      db
        .update(checklistItems)
        .set({ label: 'Changed' })
        .where(eq(checklistItems.versionId, v!.id)),
      '23001',
    );
  });

  it('keeps people, labs and items: delete is refused (deactivate instead)', async () => {
    await expectDbError(db.delete(users).where(eq(users.id, a.la2.id)), '23001', 'NO_DELETE');
    await expectDbError(db.delete(labs).where(eq(labs.id, a.labB.id)), '23001', 'NO_DELETE');
    await expectDbError(db.delete(items).where(eq(items.id, itemId)), '23001', 'NO_DELETE');
  });

  it('keeps a deactivated person’s identity for history', async () => {
    const la2 = (await db.select().from(users).where(eq(users.id, a.la2.id)))[0]!;
    await db
      .update(users)
      .set({ status: 'DEACTIVATED', deactivatedAt: new Date(), version: la2.version + 1 })
      .where(eq(users.id, la2.id));
    const after = (await db.select().from(users).where(eq(users.id, a.la2.id)))[0]!;
    expect(after.name).toBe('Test LA B');
    expect(after.status).toBe('DEACTIVATED');
  });

  it('refuses photo keys that are absolute paths or URLs (keys must stay valid across deployments)', async () => {
    for (const key of [
      '/tmp/x.jpg',
      'C:/x.jpg',
      'https://cdn.example.org/x.jpg',
      'photos/../secrets',
    ]) {
      await expectDbError(
        photosRepository.insert(db, {
          storageKey: key,
          sha256: 'b'.repeat(64),
          contentType: 'image/jpeg',
          sizeBytes: 1,
          step: 'FLAG',
          uploadedById: a.cm.id,
        }),
        '23514',
      );
    }
  });

  it('freezes a received shipment line and a submitted audit', async () => {
    const { lines } = await shipmentsRepository.insert(
      db,
      {
        kind: 'LAB_TO_LAB',
        state: 'RESERVED',
        fromLabId: a.labA.id,
        toLabId: a.labB.id,
        createdById: a.cm.id,
        senderId: a.la.id,
      },
      [{ itemId, allocationId, quantitySent: 1 }],
    );
    await shipmentsRepository.recordLineReceipt(db, lines[0]!.id, {
      quantityAccepted: 1,
      quantityFlagged: 0,
      receivedById: a.la2.id,
    });
    await expectDbError(
      db
        .update(shipmentLines)
        .set({ quantityAccepted: 0, quantityFlagged: 1, flagReason: 'MISSING', flagNote: 'x' })
        .where(eq(shipmentLines.id, lines[0]!.id)),
      '23001',
      'ALREADY_RECEIVED',
    );

    const audit = await auditsRepository.start(
      db,
      { labId: a.labA.id, auditDate: '2026-12-01', startedById: a.la.id },
      [{ allocationId, itemId, quantity: 1, group: 'IN_LAB', mark: 'PRESENT', photoId }],
    );
    await auditsRepository.submit(db, audit.id, audit.version, a.la.id);
    await expectDbError(
      db.update(auditLines).set({ mark: 'MISSING' }).where(eq(auditLines.auditId, audit.id)),
      '23001',
      'AUDIT_SUBMITTED',
    );
    await expectDbError(
      db.update(audits).set({ version: 99 }).where(eq(audits.id, audit.id)),
      '23001',
      'AUDIT_SUBMITTED',
    );
  });

  it('history lines must describe the allocation they reference', async () => {
    const { item: other } = await db.transaction((tx) =>
      itemsRepository.insertWithAllocation(
        tx,
        {
          name: 'Other',
          unitCostPaise: 1,
          serialOrTag: null,
          totalQuantity: 1,
          createdById: a.cm.id,
        },
        {
          status: 'WITH_CENTRAL_MANAGER',
          responsibleUserId: a.cm.id,
          labId: null,
          destinationLabId: null,
          shipmentId: null,
          studentRequestId: null,
          studentId: null,
        },
      ),
    );
    await expectDbError(
      historyRepository.append(db, [
        {
          eventType: 'ACCEPTED',
          actorId: a.la.id,
          itemId: other.id,
          allocationId,
          quantity: 1,
          toStatus: 'IN_LAB',
          correlationId: randomUUID(),
        },
      ]),
      '23514',
      'HISTORY_MISMATCH',
    );
  });
});
