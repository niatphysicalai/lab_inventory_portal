import { count, desc, eq } from 'drizzle-orm';
import { historyLines, photos } from '@/server/db/schema';
import type { DbExecutor } from '@/server/repositories/types';

export type HistoryRow = typeof historyLines.$inferSelect;
export type NewHistoryLine = typeof historyLines.$inferInsert;
export type PhotoRow = typeof photos.$inferSelect;
export type NewPhoto = typeof photos.$inferInsert;

/**
 * Append-only by design: there is deliberately NO update or delete method (FR-20, D-011).
 * The database rejects UPDATE/DELETE/TRUNCATE as well (0001_integrity).
 */
export interface HistoryRepository {
  append(tx: DbExecutor, lines: NewHistoryLine[]): Promise<HistoryRow[]>;
  listByItem(
    db: DbExecutor,
    itemId: string,
    page: { page: number; pageSize: number },
  ): Promise<{ rows: HistoryRow[]; total: number }>;
}

export const historyRepository: HistoryRepository = {
  async append(tx, lines) {
    if (!lines.length) return [];
    return tx.insert(historyLines).values(lines).returning();
  },
  async listByItem(db, itemId, { page, pageSize }) {
    const [rows, [totalRow]] = await Promise.all([
      db
        .select()
        .from(historyLines)
        .where(eq(historyLines.itemId, itemId))
        .orderBy(desc(historyLines.occurredAt), desc(historyLines.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db.select({ n: count() }).from(historyLines).where(eq(historyLines.itemId, itemId)),
    ]);
    return { rows, total: totalRow?.n ?? 0 };
  },
};

/** Photo metadata. Append-only; the object itself lives in photo storage under `storageKey` (D-017). */
export interface PhotosRepository {
  insert(tx: DbExecutor, photo: NewPhoto): Promise<PhotoRow>;
  findById(db: DbExecutor, id: string): Promise<PhotoRow | undefined>;
}

export const photosRepository: PhotosRepository = {
  async insert(tx, photo) {
    const [row] = await tx.insert(photos).values(photo).returning();
    return row as PhotoRow;
  },
  async findById(db, id) {
    const [row] = await db.select().from(photos).where(eq(photos.id, id));
    return row;
  },
};
