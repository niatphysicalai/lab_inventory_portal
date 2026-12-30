/**
 * Password recovery via 6-digit OTP (Email or Phone) + recovery contact management.
 * Applies to all active roles (Central Manager, Lab Manager, Instructor, Student).
 *
 * Security invariants:
 * - Only salted SHA-256 hashes of OTP codes are stored (never plaintext).
 * - Advisory locks serialize per-NIAT-ID OTP requests and verifications.
 * - Cooldown (60s), per-NIAT-ID window (5 sends / 15 min), per-IP window (20 / 15 min),
 *   and per-OTP attempt cap (5 wrong guesses invalidates the code).
 * - Valid OTP signs the user in directly, revokes prior sessions, and flags `mustChangePassword = true`
 *   with `sessions.otpVerifiedAt = now` so the user gets an optional password-reset prompt (without needing
 *   their forgotten password) or can skip straight to their workspace.
 */
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import {
  RecoveryLookupRequest,
  RequestOtpRequest,
  UpdateRecoveryContactRequest,
  VerifyOtpRequest,
  type RecoveryChannelOption,
  type RecoveryLookupResponse,
  type RequestOtpResponse,
} from '@/contracts/api/auth';
import type { SessionUser } from '@/contracts/auth/context';
import {
  maskEmail,
  maskPhone,
  parseRecoveryEmail,
  parseRecoveryPhone,
} from '@/contracts/auth/recovery';
import { createSession, sessionUser, type SessionPolicy } from '@/server/auth/session';
import type { SignInResult } from '@/server/auth/sign-in';
import type { OtpDeliveryProvider } from '@/server/auth/otp-delivery';
import { usersRepository, type DbExecutor, type UserRow } from '@/server/repositories';
import { authRecordsRepository } from '@/server/repositories/access/auth-records';
import { passwordResetOtpsRepository } from '@/server/repositories/access/password-reset-otps';
import { ServiceError } from '@/server/services/shared/errors';
import { parseInput } from '@/server/services/shared/mappers';

export const OTP_POLICY = {
  ttlMinutes: 10,
  resendCooldownSeconds: 60,
  maxSendsPerWindow: 5,
  windowMinutes: 15,
  maxVerifyAttempts: 5,
  maxPerIp: 20,
  otpSessionChangeWindowMinutes: 15,
} as const;

const ipKey = (ip: string) => createHash('sha256').update(ip).digest('hex');

export function hashOtpCode(salt: string, code: string): string {
  return createHash('sha256').update(`${salt}:${code}`).digest('hex');
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

function generateSixDigitCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

/** Shared helper to validate and prepare contact patches inside a transaction. */
export async function resolveContactPatch(
  tx: DbExecutor,
  user: UserRow,
  input: { email?: string | null; phone?: string | null },
  options?: { requirePhone?: boolean },
): Promise<Partial<Pick<UserRow, 'email' | 'phone'>>> {
  const fieldErrors: { path: string; message: string }[] = [];
  const patch: Partial<Pick<UserRow, 'email' | 'phone'>> = {};

  if (input.email !== undefined) {
    const parsed = parseRecoveryEmail(input.email);
    if ('error' in parsed) {
      fieldErrors.push({ path: 'email', message: parsed.error });
    } else {
      if (parsed.value && parsed.value !== (user.email?.toLowerCase() ?? null)) {
        const existing = await usersRepository.findByEmail(tx, parsed.value);
        if (existing && existing.id !== user.id) {
          fieldErrors.push({
            path: 'email',
            message: 'This email address is already linked to another account.',
          });
        }
      }
      patch.email = parsed.value;
    }
  }

  if (input.phone !== undefined) {
    const parsed = parseRecoveryPhone(input.phone);
    if ('error' in parsed) {
      fieldErrors.push({ path: 'phone', message: parsed.error });
    } else if (options?.requirePhone && !parsed.value) {
      fieldErrors.push({ path: 'phone', message: 'Enter your phone number.' });
    } else {
      if (parsed.value && parsed.value !== (user.phone ?? null)) {
        const existing = await usersRepository.findByPhone(tx, parsed.value);
        if (existing && existing.id !== user.id) {
          fieldErrors.push({
            path: 'phone',
            message: 'This phone number is already linked to another account.',
          });
        }
      }
      patch.phone = parsed.value;
    }
  } else if (options?.requirePhone && !user.phone?.trim()) {
    fieldErrors.push({ path: 'phone', message: 'Enter your phone number.' });
  }

  if (fieldErrors.length > 0) {
    throw new ServiceError('VALIDATION_FAILED', fieldErrors[0]!.message, { fieldErrors });
  }
  return patch;
}

/**
 * Ensures the signed-in user has a phone number on file before raising a request.
 * Portal browsing remains open, while requests require a reachable phone number.
 */
export async function requireUserPhone(tx: DbExecutor, userId: string): Promise<string> {
  const user = await usersRepository.findById(tx, userId);
  const phone = user?.phone?.trim();
  if (!phone) {
    throw new ServiceError('VALIDATION_FAILED', 'Add your phone number before raising a request.', {
      action: 'Enter your mobile number to continue.',
      fieldErrors: [
        { path: 'phone', message: 'Phone number is required before raising a request.' },
      ],
    });
  }
  return phone;
}

/** Updates contact details for the signed-in user (all roles). Phone is compulsory; email is optional. */
export async function updateRecoveryContact(
  db: DbExecutor,
  userId: string,
  input: unknown,
): Promise<SessionUser> {
  const req = parseInput(UpdateRecoveryContactRequest, input);
  const updated = await db.transaction(async (tx) => {
    const user = await usersRepository.findById(tx, userId);
    if (!user || user.status !== 'ACTIVE') {
      throw new ServiceError('FORBIDDEN', 'This account cannot update contact details.');
    }
    const patch = await resolveContactPatch(tx, user, req, { requirePhone: true });
    if (Object.keys(patch).length === 0) return user;
    return usersRepository.updateProfile(tx, user.id, user.version, patch);
  });
  return sessionUser(updated);
}

/** Looks up masked recovery channels available for an active account by NIAT ID. */
export async function lookupRecoveryChannels(
  db: DbExecutor,
  input: unknown,
  meta: { ip?: string | null; now: Date },
): Promise<RecoveryLookupResponse> {
  const { niatId } = parseInput(RecoveryLookupRequest, input);
  const key = `otp-lookup:${niatId.toLowerCase()}`;
  const ipHash = meta.ip ? ipKey(meta.ip) : 'untrusted';
  const since = new Date(meta.now.getTime() - OTP_POLICY.windowMinutes * 60 * 1000);

  const outcome = await db.transaction(async (tx) => {
    await authRecordsRepository.lockKey(tx, key);
    if (meta.ip) {
      const ipCount = await authRecordsRepository.countFailures(tx, { ipHash }, since);
      if (ipCount >= OTP_POLICY.maxPerIp) {
        return { kind: 'rate-limited' as const };
      }
    }
    const user = await usersRepository.findByNiatId(tx, niatId);
    if (!user || user.status !== 'ACTIVE') {
      await authRecordsRepository.recordAttempt(tx, {
        emailKey: key,
        ipHash,
        succeeded: false,
        attemptedAt: meta.now,
      });
      return { kind: 'ok' as const, channels: [] as RecoveryChannelOption[] };
    }
    const channels: RecoveryChannelOption[] = [];
    if (user.email) channels.push({ channel: 'EMAIL', masked: maskEmail(user.email) });
    if (user.phone) channels.push({ channel: 'PHONE', masked: maskPhone(user.phone) });
    return { kind: 'ok' as const, channels };
  });

  if (outcome.kind === 'rate-limited') {
    throw new ServiceError('RATE_LIMITED', 'Too many recovery attempts.', {
      action: `Wait ${OTP_POLICY.windowMinutes} minutes, then try again.`,
    });
  }
  return { channels: outcome.channels };
}

/** Generates, stores (hashed), and dispatches a 6-digit recovery OTP. */
export async function requestPasswordResetOtp(
  db: DbExecutor,
  input: unknown,
  meta: { ip?: string | null; now: Date },
  delivery: OtpDeliveryProvider,
): Promise<RequestOtpResponse> {
  const { niatId, channel } = parseInput(RequestOtpRequest, input);
  const key = `otp-request:${niatId.toLowerCase()}`;
  const ipHash = meta.ip ? ipKey(meta.ip) : 'untrusted';
  const since = new Date(meta.now.getTime() - OTP_POLICY.windowMinutes * 60 * 1000);
  const expiresAt = new Date(meta.now.getTime() + OTP_POLICY.ttlMinutes * 60 * 1000);

  type PrepOutcome =
    | { kind: 'error'; error: ServiceError }
    | {
        kind: 'ready';
        otpId: string;
        code: string;
        destination: string;
        masked: string;
        userName: string;
      };

  const prep: PrepOutcome = await db.transaction(async (tx) => {
    await authRecordsRepository.lockKey(tx, key);
    if (meta.ip) {
      const ipFailures = await authRecordsRepository.countFailures(tx, { ipHash }, since);
      if (ipFailures >= OTP_POLICY.maxPerIp) {
        return {
          kind: 'error',
          error: new ServiceError('RATE_LIMITED', 'Too many recovery code requests.', {
            action: `Wait ${OTP_POLICY.windowMinutes} minutes, then try again.`,
          }),
        };
      }
    }

    const user = await usersRepository.findByNiatId(tx, niatId);
    const destination =
      user && user.status === 'ACTIVE' ? (channel === 'EMAIL' ? user.email : user.phone) : null;

    if (!user || user.status !== 'ACTIVE' || !destination) {
      await authRecordsRepository.recordAttempt(tx, {
        emailKey: key,
        ipHash,
        succeeded: false,
        attemptedAt: meta.now,
      });
      return {
        kind: 'error',
        error: new ServiceError(
          'VALIDATION_FAILED',
          'No active recovery contact is available for that NIAT ID and channel.',
          {
            action: 'Check your NIAT ID or contact the Central Manager for help.',
          },
        ),
      };
    }

    // Cooldown check (60 seconds between sends).
    const recent = await passwordResetOtpsRepository.findMostRecentForUser(tx, user.id);
    if (recent) {
      const elapsedSeconds = (meta.now.getTime() - recent.createdAt.getTime()) / 1000;
      if (elapsedSeconds < OTP_POLICY.resendCooldownSeconds) {
        const wait = Math.max(1, Math.ceil(OTP_POLICY.resendCooldownSeconds - elapsedSeconds));
        return {
          kind: 'error',
          error: new ServiceError('RATE_LIMITED', 'Please wait before requesting another code.', {
            action: `Wait ${wait} second${wait === 1 ? '' : 's'}, then try again.`,
          }),
        };
      }
    }

    // Window cap (max 5 sends per 15 minutes per user).
    const sentInWindow = await passwordResetOtpsRepository.countSentSince(tx, user.id, since);
    if (sentInWindow >= OTP_POLICY.maxSendsPerWindow) {
      return {
        kind: 'error',
        error: new ServiceError('RATE_LIMITED', 'Too many recovery codes requested.', {
          action: `Wait ${OTP_POLICY.windowMinutes} minutes, then try again.`,
        }),
      };
    }

    await passwordResetOtpsRepository.invalidateActiveForUser(tx, user.id, meta.now);
    const code = generateSixDigitCode();
    const salt = randomBytes(16).toString('hex');
    const codeHash = hashOtpCode(salt, code);
    const inserted = await passwordResetOtpsRepository.insert(tx, {
      userId: user.id,
      channel,
      destination,
      codeHash,
      salt,
      expiresAt,
      createdAt: meta.now,
    });

    return {
      kind: 'ready',
      otpId: inserted.id,
      code,
      destination,
      masked: channel === 'EMAIL' ? maskEmail(destination) : maskPhone(destination),
      userName: user.name,
    };
  });

  if (prep.kind === 'error') throw prep.error;

  try {
    const result = await delivery.send({
      channel,
      destination: prep.destination,
      code: prep.code,
      userName: prep.userName,
      expiresMinutes: OTP_POLICY.ttlMinutes,
    });
    return {
      channel,
      masked: prep.masked,
      expiresInSeconds: OTP_POLICY.ttlMinutes * 60,
      resendAfterSeconds: OTP_POLICY.resendCooldownSeconds,
      ...(result.mode === 'dev' && result.devCode ? { devCode: result.devCode } : {}),
    };
  } catch (err) {
    // Delivery failed: invalidate the unused OTP so it cannot linger in the table.
    await passwordResetOtpsRepository.consume(db, prep.otpId, meta.now).catch(() => undefined);
    throw err;
  }
}

/**
 * Verifies a 6-digit OTP and signs the user in directly, setting `mustChangePassword = true`
 * and `sessions.otpVerifiedAt = now` so the user is offered the password-reset prompt (or can skip).
 */
export async function verifyPasswordResetOtp(
  db: DbExecutor,
  input: unknown,
  meta: { ip?: string | null; userAgent?: string | null; now: Date; policy: SessionPolicy },
): Promise<SignInResult> {
  const { niatId, code } = parseInput(VerifyOtpRequest, input);
  const key = `otp-verify:${niatId.toLowerCase()}`;
  const ipHash = meta.ip ? ipKey(meta.ip) : 'untrusted';
  const since = new Date(meta.now.getTime() - OTP_POLICY.windowMinutes * 60 * 1000);

  type VerifyOutcome =
    { kind: 'ok'; result: SignInResult } | { kind: 'error'; error: ServiceError };

  const outcome: VerifyOutcome = await db.transaction(async (tx) => {
    await authRecordsRepository.lockKey(tx, key);
    if (meta.ip) {
      const ipFailures = await authRecordsRepository.countFailures(tx, { ipHash }, since);
      if (ipFailures >= OTP_POLICY.maxPerIp) {
        return {
          kind: 'error',
          error: new ServiceError('RATE_LIMITED', 'Too many failed code attempts.', {
            action: `Wait ${OTP_POLICY.windowMinutes} minutes, then try again.`,
          }),
        };
      }
    }

    const user = await usersRepository.findByNiatId(tx, niatId);
    const activeOtp =
      user && user.status === 'ACTIVE'
        ? await passwordResetOtpsRepository.findLatestActiveForUser(tx, user.id, meta.now)
        : undefined;

    if (!user || user.status !== 'ACTIVE' || !activeOtp) {
      await authRecordsRepository.recordAttempt(tx, {
        emailKey: key,
        ipHash,
        succeeded: false,
        attemptedAt: meta.now,
      });
      return {
        kind: 'error',
        error: new ServiceError('UNAUTHENTICATED', 'This code is invalid or has expired.', {
          action: 'Request a new one-time code and try again.',
        }),
      };
    }

    const expected = activeOtp.codeHash;
    const candidate = hashOtpCode(activeOtp.salt, code);
    const matched = constantTimeHexEqual(expected, candidate);

    if (!matched) {
      const nextAttempts = activeOtp.attempts + 1;
      await passwordResetOtpsRepository.incrementAttempts(tx, activeOtp.id, activeOtp.attempts);
      if (nextAttempts >= OTP_POLICY.maxVerifyAttempts) {
        await passwordResetOtpsRepository.consume(tx, activeOtp.id, meta.now);
      }
      await authRecordsRepository.recordAttempt(tx, {
        emailKey: key,
        ipHash,
        succeeded: false,
        attemptedAt: meta.now,
      });
      const remaining = OTP_POLICY.maxVerifyAttempts - nextAttempts;
      return {
        kind: 'error',
        error: new ServiceError(
          'UNAUTHENTICATED',
          remaining > 0
            ? 'That code is not correct.'
            : 'Too many wrong attempts. This code has been invalidated.',
          {
            action:
              remaining > 0
                ? `${remaining} attempt${remaining === 1 ? '' : 's'} remaining before you need a new code.`
                : 'Request a new one-time code to continue.',
          },
        ),
      };
    }

    await passwordResetOtpsRepository.consume(tx, activeOtp.id, meta.now);
    await authRecordsRepository.recordAttempt(tx, {
      emailKey: key,
      ipHash,
      succeeded: true,
      attemptedAt: meta.now,
    });

    const updatedUser = user.mustChangePassword
      ? user
      : await usersRepository.setMustChangePassword(tx, user.id, user.version, true);

    // Revoke all previous sessions when recovering via OTP.
    await authRecordsRepository.deleteSessionsOfUser(tx, updatedUser.id);
    const session = await createSession(tx, updatedUser.id, meta.now, meta.policy, meta.userAgent, {
      otpVerifiedAt: meta.now,
    });

    return {
      kind: 'ok',
      result: {
        user: sessionUser(updatedUser),
        mustChangePassword: true,
        token: session.token,
        expiresAt: session.expiresAt,
      },
    };
  });

  if (outcome.kind === 'error') throw outcome.error;
  return outcome.result;
}
