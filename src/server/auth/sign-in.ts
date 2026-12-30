/**
 * Sign-in (staff and students), password change and attempt throttling (AUTHENTICATION.md §2). FR-01: staff and (for now, instead of NxtWave SSO)
 * students use email and password; deactivated accounts can't sign in.
 * There is no self-registration: accounts are created only by the Central Manager or the operator command.
 *
 * Throttling (security audit S3; values are engineering defaults pending Q-42):
 * - Attempts for one email are serialized with a transaction-scoped advisory lock, so parallel guesses can't
 *   all pass the check before any failure is recorded.
 * - No hard lockout of a known email: after 5 failures in 15 minutes each further attempt must wait
 *   1, 2, 4 … up to 60 seconds after the previous failure. Refused (rate-limited) attempts are not counted,
 *   so an attacker can't keep the real person out for long, and guessing is capped at about one per minute.
 * - Per client IP: 20 failures in 15 minutes, only when the IP comes from a trusted proxy (TRUSTED_PROXY_HOPS);
 *   a client-supplied X-Forwarded-For is never trusted.
 */
import { createHash } from 'node:crypto';
import {
  ChangePasswordRequest,
  SignInRequest,
  SkipPasswordChangeRequest,
} from '@/contracts/api/auth';
import type { SessionUser } from '@/contracts/auth/context';
import { sessionsRepository, usersRepository, type DbExecutor } from '@/server/repositories';
import { authRecordsRepository } from '@/server/repositories/access/auth-records';
import { ServiceError } from '@/server/services/shared/errors';
import { parseInput } from '@/server/services/shared/mappers';
import { hashPassword, newPasswordProblem, verifyPassword } from '@/server/auth/password';
import { OTP_POLICY, resolveContactPatch } from '@/server/auth/recovery';
import { createSession, hashToken, sessionUser, type SessionPolicy } from '@/server/auth/session';

export const THROTTLE = {
  windowMinutes: 15,
  freeFailuresPerEmail: 5,
  maxDelaySeconds: 60,
  perIp: 20,
  changePasswordFailures: 5,
} as const;

/** One message for every failure, so a caller can't learn which NIAT IDs exist or are deactivated. */
export const SIGN_IN_FAILED = 'NIAT ID or password is incorrect, or the account is not active.';

export interface SignInResult {
  user: SessionUser;
  mustChangePassword: boolean;
  token: string;
  expiresAt: Date;
}

const ipKey = (ip: string) => createHash('sha256').update(ip).digest('hex');

/** Seconds the next attempt must wait after `failures` failures (0 while under the free allowance). */
export function requiredDelaySeconds(failures: number) {
  if (failures < THROTTLE.freeFailuresPerEmail) return 0;
  return Math.min(THROTTLE.maxDelaySeconds, 2 ** (failures - THROTTLE.freeFailuresPerEmail));
}

const rateLimited = (seconds: number) =>
  new ServiceError('RATE_LIMITED', 'Too many sign-in attempts.', {
    action:
      seconds >= 60
        ? `Wait ${Math.ceil(seconds / 60)} minute${seconds >= 120 ? 's' : ''}, then try again.`
        : `Wait ${seconds} second${seconds === 1 ? '' : 's'}, then try again.`,
  });

async function emailThrottle(tx: DbExecutor, key: string, now: Date) {
  const since = new Date(now.getTime() - THROTTLE.windowMinutes * 60 * 1000);
  const failures = await authRecordsRepository.countFailures(tx, { emailKey: key }, since);
  const delay = requiredDelaySeconds(failures);
  if (!delay) return;
  const last = await authRecordsRepository.lastFailureAt(tx, key, since);
  const waited = last ? (now.getTime() - last.getTime()) / 1000 : Infinity;
  if (waited < delay) throw rateLimited(Math.ceil(delay - waited));
}

type Outcome =
  | { kind: 'ok'; result: SignInResult }
  | { kind: 'failed' }
  | { kind: 'error'; error: ServiceError };

export async function signIn(
  db: DbExecutor,
  input: unknown,
  meta: { ip?: string | null; userAgent?: string | null; now: Date; policy: SessionPolicy },
): Promise<SignInResult> {
  const { niatId, password } = parseInput(SignInRequest, input);
  const key = niatId.toLowerCase();
  const ipHash = meta.ip ? ipKey(meta.ip) : 'untrusted';
  // The failure must be recorded and committed even though sign-in fails, so the transaction returns an
  // outcome and the error is thrown only after it commits.
  const outcome: Outcome = await db.transaction(async (tx) => {
    await authRecordsRepository.lockKey(tx, `sign-in:${key}`);
    try {
      await emailThrottle(tx, key, meta.now);
      if (meta.ip) {
        const since = new Date(meta.now.getTime() - THROTTLE.windowMinutes * 60 * 1000);
        if ((await authRecordsRepository.countFailures(tx, { ipHash }, since)) >= THROTTLE.perIp)
          throw rateLimited(THROTTLE.windowMinutes * 60);
      }
    } catch (e) {
      if (e instanceof ServiceError) return { kind: 'error', error: e };
      throw e;
    }
    const user = await usersRepository.findByNiatId(tx, niatId);
    const passwordOk = await verifyPassword(user?.passwordHash, password);
    const ok = !!user && passwordOk && user.status === 'ACTIVE';
    await authRecordsRepository.recordAttempt(tx, {
      emailKey: key,
      ipHash,
      succeeded: ok,
      attemptedAt: meta.now,
    });
    if (!ok || !user) return { kind: 'failed' };
    const session = await createSession(tx, user.id, meta.now, meta.policy, meta.userAgent);
    return {
      kind: 'ok',
      result: {
        user: sessionUser(user),
        mustChangePassword: user.mustChangePassword,
        token: session.token,
        expiresAt: session.expiresAt,
      },
    };
  });
  if (outcome.kind === 'error') throw outcome.error;
  if (outcome.kind === 'failed')
    throw new ServiceError('UNAUTHENTICATED', SIGN_IN_FAILED, {
      action:
        'Check your NIAT ID and password. If your account was deactivated, ask the Central Manager.',
    });
  return outcome.result;
}

/**
 * Changes the signed-in person's password. Clears "must change password" and ends their OTHER sessions.
 * - Normal password changes require `currentPassword` (throttled: 5 failures per 15 minutes).
 * - Immediately after OTP recovery sign-in (`sessions.otpVerifiedAt` within 15 min AND `mustChangePassword`),
 *   `currentPassword` is not required; saving consumes the one-time `otpVerifiedAt` privilege.
 * - Optionally saves recovery `email` / `phone` in the same atomic transaction.
 */
export async function changePassword(
  db: DbExecutor,
  userId: string,
  currentSessionToken: string,
  input: unknown,
  now: Date = new Date(),
) {
  const req = parseInput(ChangePasswordRequest, input);
  const key = `change-password:${userId}`;
  const since = new Date(now.getTime() - THROTTLE.windowMinutes * 60 * 1000);
  const currentSessionHash = hashToken(currentSessionToken);
  const otpWindowMs = OTP_POLICY.otpSessionChangeWindowMinutes * 60 * 1000;

  const outcome = await db.transaction(async (tx) => {
    await authRecordsRepository.lockKey(tx, key);
    const sessionPair = await authRecordsRepository.findSessionWithUser(tx, currentSessionHash);
    const user = sessionPair?.user ?? (await usersRepository.findById(tx, userId));
    if (!user || user.id !== userId || user.status !== 'ACTIVE') return 'forbidden' as const;

    const isOtpRecovery =
      user.mustChangePassword &&
      !!sessionPair?.session.otpVerifiedAt &&
      now.getTime() - sessionPair.session.otpVerifiedAt.getTime() <= otpWindowMs;

    if (!isOtpRecovery) {
      if (
        (await authRecordsRepository.countFailures(tx, { emailKey: key }, since)) >=
        THROTTLE.changePasswordFailures
      )
        return 'limited' as const;
      if (!req.currentPassword) return 'wrong' as const;
      const ok = await verifyPassword(user.passwordHash, req.currentPassword);
      await authRecordsRepository.recordAttempt(tx, {
        emailKey: key,
        ipHash: 'n/a',
        succeeded: ok,
        attemptedAt: now,
      });
      if (!ok) return 'wrong' as const;
    }

    const contactPatch = await resolveContactPatch(tx, user, {
      email: req.email,
      phone: req.phone,
    });
    const effectiveEmail = contactPatch.email !== undefined ? contactPatch.email : user.email;
    const problem = newPasswordProblem(req.newPassword, {
      niatId: user.niatId,
      email: effectiveEmail,
      currentPassword: isOtpRecovery ? undefined : req.currentPassword,
    });
    if (problem) return { problem };

    let current = user;
    if (Object.keys(contactPatch).length > 0) {
      current = await usersRepository.updateProfile(tx, current.id, current.version, contactPatch);
    }
    await usersRepository.setPasswordHash(
      tx,
      current.id,
      current.version,
      await hashPassword(req.newPassword),
      false,
    );
    await sessionsRepository.clearOtpVerified(tx, currentSessionHash);
    await authRecordsRepository.deleteSessionsOfUser(tx, current.id, currentSessionHash);
    return 'changed' as const;
  });
  if (outcome === 'changed') return;
  if (outcome === 'limited')
    throw new ServiceError('RATE_LIMITED', 'Too many wrong current passwords.', {
      action: `Wait ${THROTTLE.windowMinutes} minutes, then try again.`,
    });
  if (outcome === 'forbidden')
    throw new ServiceError('FORBIDDEN', 'This account cannot change its password.');
  if (outcome === 'wrong')
    throw new ServiceError('VALIDATION_FAILED', 'Your current password is not correct.', {
      fieldErrors: [{ path: 'currentPassword', message: 'Not correct.' }],
    });
  throw new ServiceError('VALIDATION_FAILED', outcome.problem, {
    fieldErrors: [{ path: 'newPassword', message: outcome.problem }],
  });
}

/**
 * Dismisses the first-login or post-OTP password change prompt so a user can continue directly.
 * Optionally saves any recovery email/phone entered before skipping, and clears one-time OTP privilege.
 */
export async function skipPasswordChange(
  db: DbExecutor,
  userId: string,
  currentSessionToken?: string | null,
  input?: unknown,
): Promise<void> {
  const req =
    input !== undefined && input !== null ? parseInput(SkipPasswordChangeRequest, input) : {};
  await db.transaction(async (tx) => {
    let user = await usersRepository.findById(tx, userId);
    if (!user || user.status !== 'ACTIVE')
      throw new ServiceError('FORBIDDEN', 'This account is not active.');
    const contactPatch = await resolveContactPatch(tx, user, req);
    if (Object.keys(contactPatch).length > 0) {
      user = await usersRepository.updateProfile(tx, user.id, user.version, contactPatch);
    }
    if (user.mustChangePassword) {
      await usersRepository.clearMustChangePassword(tx, user.id, user.version);
    }
    if (currentSessionToken) {
      await sessionsRepository.clearOtpVerified(tx, hashToken(currentSessionToken));
    }
  });
}
