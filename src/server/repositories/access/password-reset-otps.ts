/** Data access for password recovery OTPs (salted SHA-256 hashes only). */
import { and, count, desc, eq, gt, gte, isNull } from 'drizzle-orm';
import { passwordResetOtps } from '@/server/db/schema';
import type { DbExecutor } from '@/server/repositories/types';

export type PasswordResetOtpRow = typeof passwordResetOtps.$inferSelect;

export interface PasswordResetOtpsRepository {
  insert(
    tx: DbExecutor,
    row: {
      userId: string;
      channel: 'EMAIL' | 'PHONE';
      destination: string;
      codeHash: string;
      salt: string;
      expiresAt: Date;
      createdAt: Date;
    },
  ): Promise<PasswordResetOtpRow>;
  invalidateActiveForUser(tx: DbExecutor, userId: string, now: Date): Promise<void>;
  findLatestActiveForUser(
    tx: DbExecutor,
    userId: string,
    now: Date,
  ): Promise<PasswordResetOtpRow | undefined>;
  findMostRecentForUser(tx: DbExecutor, userId: string): Promise<PasswordResetOtpRow | undefined>;
  countSentSince(tx: DbExecutor, userId: string, since: Date): Promise<number>;
  incrementAttempts(tx: DbExecutor, id: string, currentAttempts: number): Promise<void>;
  consume(tx: DbExecutor, id: string, now: Date): Promise<void>;
}

export const passwordResetOtpsRepository: PasswordResetOtpsRepository = {
  async insert(tx, row) {
    const [inserted] = await tx.insert(passwordResetOtps).values(row).returning();
    return inserted as PasswordResetOtpRow;
  },

  async invalidateActiveForUser(tx, userId, now) {
    await tx
      .update(passwordResetOtps)
      .set({ consumedAt: now })
      .where(and(eq(passwordResetOtps.userId, userId), isNull(passwordResetOtps.consumedAt)));
  },

  async findLatestActiveForUser(tx, userId, now) {
    const [row] = await tx
      .select()
      .from(passwordResetOtps)
      .where(
        and(
          eq(passwordResetOtps.userId, userId),
          isNull(passwordResetOtps.consumedAt),
          gt(passwordResetOtps.expiresAt, now),
        ),
      )
      .orderBy(desc(passwordResetOtps.createdAt))
      .limit(1);
    return row;
  },

  async findMostRecentForUser(tx, userId) {
    const [row] = await tx
      .select()
      .from(passwordResetOtps)
      .where(eq(passwordResetOtps.userId, userId))
      .orderBy(desc(passwordResetOtps.createdAt))
      .limit(1);
    return row;
  },

  async countSentSince(tx, userId, since) {
    const [r] = await tx
      .select({ n: count() })
      .from(passwordResetOtps)
      .where(and(eq(passwordResetOtps.userId, userId), gte(passwordResetOtps.createdAt, since)));
    return r?.n ?? 0;
  },

  async incrementAttempts(tx, id, currentAttempts) {
    await tx
      .update(passwordResetOtps)
      .set({ attempts: currentAttempts + 1 })
      .where(eq(passwordResetOtps.id, id));
  },

  async consume(tx, id, now) {
    await tx.update(passwordResetOtps).set({ consumedAt: now }).where(eq(passwordResetOtps.id, id));
  },
};
