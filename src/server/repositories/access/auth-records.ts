/**
 * Session and sign-in throttling queries for authentication (AUTHENTICATION.md §2–3).
 * Added in the API/auth phase at the integration/API engineer's request (see docs/HANDOFF.md).
 * Sessions are deletable (they are not history); auth attempts are throttling records only.
 */
import { and, count, eq, gte, max, ne, sql } from 'drizzle-orm';
import { authAttempts, sessions, users } from '@/server/db/schema';
import type { DbExecutor } from '@/server/repositories/types';
import type { SessionRow, UserRow } from '@/server/repositories/access/people-and-labs';

export interface AuthRecordsRepository {
  /** The session with its user, by the SHA-256 hash of the cookie token. */
  findSessionWithUser(
    db: DbExecutor,
    idHash: string,
  ): Promise<{ session: SessionRow; user: UserRow } | undefined>;
  /** Sliding expiry: records activity and extends the idle deadline (never past the absolute limit). */
  touchSession(db: DbExecutor, idHash: string, lastSeenAt: Date, expiresAt: Date): Promise<void>;
  /** Ends every session of a person, optionally keeping one (password change keeps the current one). */
  deleteSessionsOfUser(db: DbExecutor, userId: string, exceptIdHash?: string): Promise<void>;
  recordAttempt(
    db: DbExecutor,
    a: { emailKey: string; ipHash: string; succeeded: boolean; attemptedAt: Date },
  ): Promise<void>;
  countFailures(
    db: DbExecutor,
    by: { emailKey?: string; ipHash?: string },
    since: Date,
  ): Promise<number>;
  /** Time of the most recent failed attempt for a key since `since`, if any (progressive delay). */
  lastFailureAt(db: DbExecutor, emailKey: string, since: Date): Promise<Date | null>;
  /** Serializes attempts for one key inside the caller's transaction (no parallel guess can slip past). */
  lockKey(tx: DbExecutor, key: string): Promise<void>;
}

export const authRecordsRepository: AuthRecordsRepository = {
  async lastFailureAt(db, emailKey, since) {
    const [r] = await db
      .select({ at: max(authAttempts.attemptedAt) })
      .from(authAttempts)
      .where(
        and(
          eq(authAttempts.emailKey, emailKey),
          eq(authAttempts.succeeded, false),
          gte(authAttempts.attemptedAt, since),
        ),
      );
    return r?.at ?? null;
  },

  async lockKey(tx, key) {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${key}))`);
  },

  async findSessionWithUser(db, idHash) {
    const [row] = await db
      .select({ session: sessions, user: users })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(eq(sessions.id, idHash));
    return row;
  },

  async touchSession(db, idHash, lastSeenAt, expiresAt) {
    await db.update(sessions).set({ lastSeenAt, expiresAt }).where(eq(sessions.id, idHash));
  },

  async deleteSessionsOfUser(db, userId, exceptIdHash) {
    await db
      .delete(sessions)
      .where(
        exceptIdHash
          ? and(eq(sessions.userId, userId), ne(sessions.id, exceptIdHash))
          : eq(sessions.userId, userId),
      );
  },

  async recordAttempt(db, a) {
    await db.insert(authAttempts).values(a);
  },

  async countFailures(db, by, since) {
    const [r] = await db
      .select({ n: count() })
      .from(authAttempts)
      .where(
        and(
          eq(authAttempts.succeeded, false),
          gte(authAttempts.attemptedAt, since),
          by.emailKey ? eq(authAttempts.emailKey, by.emailKey) : undefined,
          by.ipHash ? eq(authAttempts.ipHash, by.ipHash) : undefined,
        ),
      );
    return r?.n ?? 0;
  },
};
