import { and, asc, eq, isNull } from 'drizzle-orm';
import {
  shipmentLines,
  shipments,
  transferRequestLines,
  transferRequests,
} from '@/server/db/schema';
import { ConflictError, NotFoundError, type DbExecutor } from '@/server/repositories/types';

export type ShipmentRow = typeof shipments.$inferSelect;
export type ShipmentLineRow = typeof shipmentLines.$inferSelect;
export type NewShipment = typeof shipments.$inferInsert;
export type NewShipmentLine = Omit<typeof shipmentLines.$inferInsert, 'shipmentId'>;
export type TransferRequestRow = typeof transferRequests.$inferSelect;

export interface LineReceipt {
  quantityAccepted: number;
  quantityFlagged: number;
  receivedById: string;
  flagReason?: 'MISSING' | 'DAMAGED' | null;
  flagNote?: string | null;
  flagPhotoId?: string | null;
}

export interface ShipmentsRepository {
  insert(
    tx: DbExecutor,
    shipment: NewShipment,
    lines: NewShipmentLine[],
  ): Promise<{ shipment: ShipmentRow; lines: ShipmentLineRow[] }>;
  /** Adds lines after the shipment header exists (allocations are moved with the shipment id first). */
  addLines(
    tx: DbExecutor,
    shipmentId: string,
    lines: NewShipmentLine[],
  ): Promise<ShipmentLineRow[]>;
  findById(
    db: DbExecutor,
    id: string,
  ): Promise<{ shipment: ShipmentRow; lines: ShipmentLineRow[] } | undefined>;
  lockForUpdate(tx: DbExecutor, id: string, expectedVersion: number): Promise<ShipmentRow>;
  /** Records a receipt once. A second receipt of the same line fails (first action wins). */
  recordLineReceipt(tx: DbExecutor, lineId: string, receipt: LineReceipt): Promise<ShipmentLineRow>;
  update(
    tx: DbExecutor,
    id: string,
    expectedVersion: number,
    patch: Partial<Pick<ShipmentRow, 'state' | 'shippedAt' | 'completedAt'>>,
  ): Promise<ShipmentRow>;
}

export const shipmentsRepository: ShipmentsRepository = {
  async insert(tx, shipment, lines) {
    const [row] = await tx.insert(shipments).values(shipment).returning();
    const created = row as ShipmentRow;
    const lineRows = lines.length
      ? await tx
          .insert(shipmentLines)
          .values(lines.map((l) => ({ ...l, shipmentId: created.id })))
          .returning()
      : [];
    return { shipment: created, lines: lineRows };
  },

  async addLines(tx, shipmentId, lines) {
    if (!lines.length) return [];
    return tx
      .insert(shipmentLines)
      .values(lines.map((l) => ({ ...l, shipmentId })))
      .returning();
  },

  async findById(db, id) {
    const [shipment] = await db.select().from(shipments).where(eq(shipments.id, id));
    if (!shipment) return undefined;
    const lines = await db
      .select()
      .from(shipmentLines)
      .where(eq(shipmentLines.shipmentId, id))
      .orderBy(asc(shipmentLines.id));
    return { shipment, lines };
  },

  async lockForUpdate(tx, id, expectedVersion) {
    const [row] = await tx.select().from(shipments).where(eq(shipments.id, id)).for('update');
    if (!row) throw new NotFoundError(`Shipment ${id} not found.`);
    if (row.version !== expectedVersion)
      throw new ConflictError('This shipment has changed since it was read.', row.version);
    return row;
  },

  async recordLineReceipt(tx, lineId, r) {
    const [row] = await tx
      .update(shipmentLines)
      .set({
        quantityAccepted: r.quantityAccepted,
        quantityFlagged: r.quantityFlagged,
        receivedById: r.receivedById,
        receivedAt: new Date(),
        flagReason: r.quantityFlagged ? (r.flagReason ?? null) : null,
        flagNote: r.quantityFlagged ? (r.flagNote ?? null) : null,
        flagPhotoId: r.flagPhotoId ?? null,
      })
      .where(and(eq(shipmentLines.id, lineId), isNull(shipmentLines.receivedAt)))
      .returning();
    if (!row) throw new ConflictError('This line was already received.');
    return row;
  },

  async update(tx, id, expectedVersion, patch) {
    const [row] = await tx
      .update(shipments)
      .set({ ...patch, version: expectedVersion + 1 })
      .where(and(eq(shipments.id, id), eq(shipments.version, expectedVersion)))
      .returning();
    if (!row) throw new ConflictError('This shipment has changed since it was read.');
    return row;
  },
};

export interface TransferRequestsRepository {
  insert(
    tx: DbExecutor,
    header: Pick<TransferRequestRow, 'labId' | 'requestedById' | 'reason'>,
    lines: { description: string; itemId?: string | null; quantity: number }[],
  ): Promise<TransferRequestRow>;
  findById(
    db: DbExecutor,
    id: string,
  ): Promise<
    { request: TransferRequestRow; lines: (typeof transferRequestLines.$inferSelect)[] } | undefined
  >;
  /** WAITING → DECLINED / ACTIONED, once (first decision wins). */
  decide(
    tx: DbExecutor,
    id: string,
    expectedVersion: number,
    decision: {
      state: 'DECLINED' | 'ACTIONED';
      decidedById: string;
      decisionNote?: string | null;
      resultingShipmentId?: string | null;
    },
  ): Promise<TransferRequestRow>;
}

export const transferRequestsRepository: TransferRequestsRepository = {
  async insert(tx, header, lines) {
    const [row] = await tx.insert(transferRequests).values(header).returning();
    const request = row as TransferRequestRow;
    if (lines.length) {
      await tx.insert(transferRequestLines).values(
        lines.map((l, i) => ({
          transferRequestId: request.id,
          position: i + 1,
          description: l.description,
          itemId: l.itemId ?? null,
          quantity: l.quantity,
        })),
      );
    }
    return request;
  },

  async findById(db, id) {
    const [request] = await db.select().from(transferRequests).where(eq(transferRequests.id, id));
    if (!request) return undefined;
    const lines = await db
      .select()
      .from(transferRequestLines)
      .where(eq(transferRequestLines.transferRequestId, id))
      .orderBy(asc(transferRequestLines.position));
    return { request, lines };
  },

  async decide(tx, id, expectedVersion, d) {
    const [row] = await tx
      .update(transferRequests)
      .set({
        state: d.state,
        decidedById: d.decidedById,
        decidedAt: new Date(),
        decisionNote: d.decisionNote ?? null,
        resultingShipmentId: d.resultingShipmentId ?? null,
        version: expectedVersion + 1,
      })
      .where(
        and(
          eq(transferRequests.id, id),
          eq(transferRequests.version, expectedVersion),
          eq(transferRequests.state, 'WAITING'),
        ),
      )
      .returning();
    if (!row) throw new ConflictError('This request has already been decided or has changed.');
    return row;
  },
};
