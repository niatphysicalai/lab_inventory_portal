import { and, desc, eq, lt } from 'drizzle-orm';
import { alerts, idempotencyKeys, problems } from '@/server/db/schema';
import type { DbExecutor } from '@/server/repositories/types';

export type ProblemRow = typeof problems.$inferSelect;
export type AlertRow = typeof alerts.$inferSelect;

/** Problems (FR-22). Append-only; resolution lifecycle pending Q-02/Q-31. */
export interface ProblemsRepository {
  insert(tx: DbExecutor, problem: typeof problems.$inferInsert): Promise<ProblemRow>;
  list(
    db: DbExecutor,
    filter: { labId?: string; source?: ProblemRow['source'] },
    page: { page: number; pageSize: number },
  ): Promise<ProblemRow[]>;
}

export const problemsRepository: ProblemsRepository = {
  async insert(tx, problem) {
    const [row] = await tx.insert(problems).values(problem).returning();
    return row as ProblemRow;
  },
  async list(db, filter, { page, pageSize }) {
    const conditions = [
      filter.labId ? eq(problems.labId, filter.labId) : undefined,
      filter.source ? eq(problems.source, filter.source) : undefined,
    ].filter(Boolean);
    return db
      .select()
      .from(problems)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(problems.reportedAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize);
  },
};

export interface AlertsRepository {
  insert(tx: DbExecutor, alert: typeof alerts.$inferInsert): Promise<AlertRow>;
  latestFor(db: DbExecutor, recipientId: string, limit: number): Promise<AlertRow[]>;
}

export const alertsRepository: AlertsRepository = {
  async insert(tx, alert) {
    const [row] = await tx.insert(alerts).values(alert).returning();
    return row as AlertRow;
  },
  async latestFor(db, recipientId, limit) {
    return db
      .select()
      .from(alerts)
      .where(eq(alerts.recipientId, recipientId))
      .orderBy(desc(alerts.createdAt))
      .limit(limit);
  },
};

export type IdempotencyClaim =
  | { kind: 'NEW' }
  | { kind: 'REPLAY'; status: number | null; body: unknown }
  | { kind: 'IN_PROGRESS' }
  | { kind: 'MISMATCH' };

/**
 * Duplicate-request protection (D-013). `claim` inserts the key inside the command's transaction; a concurrent
 * duplicate blocks on the primary key until the first commits, then sees it. Same key + different body → MISMATCH.
 */
export interface IdempotencyRepository {
  claim(
    tx: DbExecutor,
    userId: string,
    key: string,
    requestHash: string,
  ): Promise<IdempotencyClaim>;
  complete(
    tx: DbExecutor,
    userId: string,
    key: string,
    status: number,
    body: unknown,
  ): Promise<void>;
  purgeOlderThan(db: DbExecutor, cutoff: Date): Promise<void>;
}

export const idempotencyRepository: IdempotencyRepository = {
  async claim(tx, userId, key, requestHash) {
    const inserted = await tx
      .insert(idempotencyKeys)
      .values({ userId, key, requestHash })
      .onConflictDoNothing()
      .returning({ key: idempotencyKeys.key });
    if (inserted.length) return { kind: 'NEW' };
    const [existing] = await tx
      .select()
      .from(idempotencyKeys)
      .where(and(eq(idempotencyKeys.userId, userId), eq(idempotencyKeys.key, key)));
    if (!existing || existing.requestHash !== requestHash) return { kind: 'MISMATCH' };
    if (existing.responseStatus === null) return { kind: 'IN_PROGRESS' };
    return { kind: 'REPLAY', status: existing.responseStatus, body: existing.responseBody };
  },
  async complete(tx, userId, key, status, body) {
    await tx
      .update(idempotencyKeys)
      .set({ responseStatus: status, responseBody: body as never })
      .where(and(eq(idempotencyKeys.userId, userId), eq(idempotencyKeys.key, key)));
  },
  async purgeOlderThan(db, cutoff) {
    await db.delete(idempotencyKeys).where(lt(idempotencyKeys.createdAt, cutoff));
  },
};
