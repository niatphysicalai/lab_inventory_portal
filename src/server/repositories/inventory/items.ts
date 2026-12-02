import { and, eq, sql } from 'drizzle-orm';
import { allocations, items } from '@/server/db/schema';
import type { AllocationRow, Placement } from '@/server/repositories/inventory/allocations';
import {
  ConflictError,
  NotFoundError,
  QuantityError,
  type DbExecutor,
} from '@/server/repositories/types';

export type ItemRow = typeof items.$inferSelect;
export type NewItem = Pick<ItemRow, 'name' | 'unitCostPaise' | 'serialOrTag' | 'createdById'> & {
  extra?: Record<string, string>;
  totalQuantity: number;
  id?: string;
};

export interface ItemsRepository {
  /** Creates an item and its first allocation together (both are needed for quantity conservation at commit). */
  insertWithAllocation(
    tx: DbExecutor,
    item: NewItem,
    placement: Placement,
  ): Promise<{ item: ItemRow; allocation: AllocationRow }>;
  findById(db: DbExecutor, id: string): Promise<ItemRow | undefined>;
  findBySerial(db: DbExecutor, serialOrTag: string): Promise<ItemRow | undefined>;
  /** Descriptive correction only (FR-07; scope pending Q-07). Status, holder and quantity never change here. */
  updateDetails(
    tx: DbExecutor,
    id: string,
    expectedVersion: number,
    patch: Partial<Pick<ItemRow, 'name' | 'unitCostPaise' | 'serialOrTag' | 'extra'>>,
  ): Promise<ItemRow>;
}

export const itemsRepository: ItemsRepository = {
  async insertWithAllocation(tx, item, placement) {
    if (!Number.isInteger(item.totalQuantity) || item.totalQuantity <= 0)
      throw new QuantityError('Quantity must be a whole number of 1 or more.');
    const [created] = await tx
      .insert(items)
      .values({ ...item, extra: item.extra ?? {} })
      .returning();
    const row = created as ItemRow;
    const [allocation] = await tx
      .insert(allocations)
      .values({ itemId: row.id, quantity: row.totalQuantity, ...placement })
      .returning();
    return { item: row, allocation: allocation as AllocationRow };
  },

  async findById(db, id) {
    const [row] = await db.select().from(items).where(eq(items.id, id));
    return row;
  },

  async findBySerial(db, serialOrTag) {
    const [row] = await db
      .select()
      .from(items)
      .where(sql`lower(${items.serialOrTag}) = lower(${serialOrTag})`);
    return row;
  },

  async updateDetails(tx, id, expectedVersion, patch) {
    const [row] = await tx.select().from(items).where(eq(items.id, id)).for('update');
    if (!row) throw new NotFoundError(`Item ${id} not found.`);
    if (row.version !== expectedVersion)
      throw new ConflictError('This item has changed since it was read.', row.version);
    const [updated] = await tx
      .update(items)
      .set({ ...patch, version: row.version + 1 })
      .where(and(eq(items.id, id), eq(items.version, row.version)))
      .returning();
    return updated as ItemRow;
  },
};
