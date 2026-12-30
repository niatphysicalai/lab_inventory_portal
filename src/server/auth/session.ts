/**
 * Database-backed sessions and the authenticated context (AUTHENTICATION.md §3–4, D-014, D-015).
 * - The cookie carries 32 random bytes (base64url); only their SHA-256 hash is stored.
 * - Idle timeout (sliding, refreshed at most every 15 minutes) and an absolute maximum.
 * - Every request re-checks that the account is ACTIVE; a deactivated account's sessions are deleted.
 * - Role and lab scope are loaded from the database. Nothing comes from the request.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { AuthContext, SessionUser } from '@/contracts/auth/context';
import { ROLE_PERMISSIONS } from '@/contracts/auth/permissions';
import {
  labsRepository,
  sessionsRepository,
  type DbExecutor,
  type UserRow,
} from '@/server/repositories';
import { authRecordsRepository } from '@/server/repositories/access/auth-records';

export interface SessionPolicy {
  idleHours: number;
  absoluteDays: number;
}

const REFRESH_EVERY_MS = 15 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

export const newSessionToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

function expiryFor(createdAt: Date, now: Date, policy: SessionPolicy) {
  const idle = now.getTime() + policy.idleHours * HOUR;
  const absolute = createdAt.getTime() + policy.absoluteDays * 24 * HOUR;
  return new Date(Math.min(idle, absolute));
}

export async function createSession(
  db: DbExecutor,
  userId: string,
  now: Date,
  policy: SessionPolicy,
  userAgent?: string | null,
  options?: { otpVerifiedAt?: Date | null },
): Promise<{ token: string; idHash: string; expiresAt: Date }> {
  const token = newSessionToken();
  const idHash = hashToken(token);
  const expiresAt = expiryFor(now, now, policy);
  await sessionsRepository.insert(db, {
    id: idHash,
    userId,
    // Use the application clock (not the database default) so idle and absolute limits share one time source.
    createdAt: now,
    lastSeenAt: now,
    expiresAt,
    userAgentHash: userAgent ? hashToken(userAgent) : null,
    otpVerifiedAt: options?.otpVerifiedAt ?? null,
  });
  return { token, idHash, expiresAt };
}

export interface ResolvedSession {
  idHash: string;
  user: UserRow;
  expiresAt: Date;
  otpVerifiedAt: Date | null;
}

/** Returns the live session for a cookie token, or null (missing, expired, or account not active). */
export async function resolveSession(
  db: DbExecutor,
  token: string | null | undefined,
  now: Date,
  policy: SessionPolicy,
): Promise<ResolvedSession | null> {
  if (!token || token.length > 200) return null;
  const idHash = hashToken(token);
  const found = await authRecordsRepository.findSessionWithUser(db, idHash);
  if (!found) return null;
  const { session, user } = found;
  const absoluteEnd = session.createdAt.getTime() + policy.absoluteDays * 24 * HOUR;
  if (session.expiresAt <= now || absoluteEnd <= now.getTime()) {
    await sessionsRepository.delete(db, idHash);
    return null;
  }
  if (user.status !== 'ACTIVE') {
    await authRecordsRepository.deleteSessionsOfUser(db, user.id);
    return null;
  }
  let expiresAt = session.expiresAt;
  if (now.getTime() - session.lastSeenAt.getTime() >= REFRESH_EVERY_MS) {
    expiresAt = expiryFor(session.createdAt, now, policy);
    await authRecordsRepository.touchSession(db, idHash, now, expiresAt);
  }
  return { idHash, user, expiresAt, otpVerifiedAt: session.otpVerifiedAt ?? null };
}

export async function destroySession(db: DbExecutor, token: string | null | undefined) {
  if (token) await sessionsRepository.delete(db, hashToken(token));
}

export const sessionUser = (u: UserRow): SessionUser => ({
  id: u.id,
  name: u.name,
  role: u.role,
  niatId: u.niatId,
  email: u.email,
  phone: u.phone ?? null,
});

/** Builds the AuthContext from the database only (API_CONTRACTS §2). */
export async function buildAuthContext(
  db: DbExecutor,
  user: UserRow,
  sessionIdHash: string,
  requestId: string = randomUUID(),
): Promise<AuthContext> {
  let labScope: AuthContext['labScope'];
  if (user.role === 'CENTRAL_MANAGER') labScope = { kind: 'ALL' };
  else if (user.role === 'STUDENT') {
    // College matching rule is pending Q-20; the student's college id is compared with the lab's key.
    const labs = await labsRepository.list(db);
    const lab = labs.find(
      (l) =>
        !!user.collegeId &&
        !!l.collegeKey &&
        l.collegeKey.toLowerCase() === user.collegeId.toLowerCase(),
    );
    labScope = {
      kind: 'STUDENT_LAB',
      labId: lab?.id ?? null,
      labActive: lab?.lifecycle === 'ACTIVE',
    };
  } else {
    const labIds = await labsRepository.labIdsForStaff(db, user.id);
    labScope = { kind: 'LABS', labIds };
  }
  return {
    userId: user.id,
    role: user.role,
    name: user.name,
    sessionId: sessionIdHash,
    labScope,
    permissions: new Set(ROLE_PERMISSIONS[user.role]),
    requestId,
  };
}
