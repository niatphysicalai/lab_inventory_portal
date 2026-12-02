import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { InventoryStatus } from '@/contracts/domain/enums';
import { allocations } from '@/server/db/schema';
import {
  ConflictError,
  NotFoundError,
  QuantityError,
  type DbExecutor,
} from '@/server/repositories/types';

export type AllocationRow = typeof allocations.$inferSelect;

/** Where a quantity ends up: exactly one status and one responsible person (D-010). */
export interface Placement {
  status: InventoryStatus;
  responsibleUserId: string;
  labId: string | null;
  destinationLabId: string | null;
  shipmentId: string | null;
  studentRequestId: string | null;
  studentId: string | null;
}

export interface MoveQuantityInput {
  allocationId: string;
  expectedVersion: number;
  quantity: number;
  to: Placement;
}

export interface AllocationsRepository {
  findById(db: DbExecutor, id: string): Promise<AllocationRow | undefined>;
  /** Locks rows FOR UPDATE in ascending id order (prevents deadlocks between concurrent commands). */
  lockForUpdate(tx: DbExecutor, ids: string[]): Promise<AllocationRow[]>;
  /**
   * The atomic quantity primitive. Inside the caller's transaction it locks the allocation, checks the
   * version (first action wins), then either re-places the whole allocation or splits `quantity` off into a new
   * allocation. Totals are unchanged, so quantity conservation holds at commit.
   */
  moveQuantity(
    tx: DbExecutor,
    input: MoveQuantityInput,
  ): Promise<{ moved: AllocationRow; remainder: AllocationRow | null }>;
  /** Moves responsibility for whole allocations to another person (staff replacement; scope pending Q-12). */
  reassignResponsibility(
    tx: DbExecutor,
    picks: { allocationId: string; expectedVersion: number }[],
    toUserId: string,
  ): Promise<AllocationRow[]>;
  listByItem(db: DbExecutor, itemId: string): Promise<AllocationRow[]>;
  listByLab(db: DbExecutor, labId: string): Promise<AllocationRow[]>;
  /** Units per status for an item (diagnostics, tests, reports on Home). */
  quantitiesByStatus(
    db: DbExecutor,
    itemId: string,
  ): Promise<Partial<Record<InventoryStatus, number>>>;
}

function assertQuantity(q: number) {
  if (!Number.isInteger(q) || q <= 0)
    throw new QuantityError('Quantity must be a whole number of 1 or more.');
}

export const allocationsRepository: AllocationsRepository = {
  async findById(db, id) {
    const [row] = await db.select().from(allocations).where(eq(allocations.id, id));
    return row;
  },

  async lockForUpdate(tx, ids) {
    if (!ids.length) return [];
    const unique = [...new Set(ids)].sort();
    return tx
      .select()
      .from(allocations)
      .where(inArray(allocations.id, unique))
      .orderBy(asc(allocations.id))
      .for('update');
  },

  async moveQuantity(tx, { allocationId, expectedVersion, quantity, to }) {
    assertQuantity(quantity);
    const [row] = await tx
      .select()
      .from(allocations)
      .where(eq(allocations.id, allocationId))
      .for('update');
    if (!row) throw new NotFoundError(`Allocation ${allocationId} not found.`);
    if (row.version !== expectedVersion)
      throw new ConflictError('This item has changed since it was read.', row.version);
    if (quantity > row.quantity) throw new QuantityError(`Only ${row.quantity} available.`);
    const now = new Date();
    if (quantity === row.quantity) {
      const [moved] = await tx
        .update(allocations)
        .set({ ...to, updatedAt: now, version: row.version + 1 })
        .where(and(eq(allocations.id, row.id), eq(allocations.version, row.version)))
        .returning();
      if (!moved) throw new ConflictError('This item has changed since it was read.');
      return { moved, remainder: null };
    }
    const [remainder] = await tx
      .update(allocations)
      .set({ quantity: row.quantity - quantity, updatedAt: now, version: row.version + 1 })
      .where(and(eq(allocations.id, row.id), eq(allocations.version, row.version)))
      .returning();
    if (!remainder) throw new ConflictError('This item has changed since it was read.');
    const [moved] = await tx
      .insert(allocations)
      .values({ itemId: row.itemId, quantity, ...to, updatedAt: now, version: 1 })
      .returning();
    return { moved: moved as AllocationRow, remainder };
  },

  async reassignResponsibility(tx, picks, toUserId) {
    const locked = await this.lockForUpdate(
      tx,
      picks.map((p) => p.allocationId),
    );
    const out: AllocationRow[] = [];
    for (const pick of picks) {
      const row = locked.find((r) => r.id === pick.allocationId);
      if (!row) throw new NotFoundError(`Allocation ${pick.allocationId} not found.`);
      if (row.version !== pick.expectedVersion)
        throw new ConflictError('This item has changed since it was read.', row.version);
      const [updated] = await tx
        .update(allocations)
        .set({ responsibleUserId: toUserId, updatedAt: new Date(), version: row.version + 1 })
        .where(and(eq(allocations.id, row.id), eq(allocations.version, row.version)))
        .returning();
      out.push(updated as AllocationRow);
    }
    return out;
  },

  async listByItem(db, itemId) {
    return db
      .select()
      .from(allocations)
      .where(eq(allocations.itemId, itemId))
      .orderBy(asc(allocations.id));
  },

  async listByLab(db, labId) {
    return db
      .select()
      .from(allocations)
      .where(sql`${allocations.labId} = ${labId} or ${allocations.destinationLabId} = ${labId}`)
      .orderBy(asc(allocations.id));
  },

  async quantitiesByStatus(db, itemId) {
    const rows = await db
      .select({ status: allocations.status, units: sql<number>`sum(${allocations.quantity})::int` })
      .from(allocations)
      .where(eq(allocations.itemId, itemId))
      .groupBy(allocations.status);
    return Object.fromEntries(rows.map((r) => [r.status, r.units]));
  },
};
