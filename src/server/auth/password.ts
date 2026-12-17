/**
 * Staff passwords (AUTHENTICATION.md §2): Argon2id with the OWASP minimum parameters, stored in the hash
 * string so they can be raised later. Password policy values are pending Q-42.
 */
import { randomBytes } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';
import { MIN_PASSWORD_LENGTH } from '@/contracts/api/auth';

export const ARGON2_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

/** A precomputed hash used when the account doesn't exist, so timing doesn't reveal which emails exist. */
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hashPassword(randomBytes(16).toString('hex')));

export async function verifyPassword(storedHash: string | null | undefined, password: string) {
  if (!storedHash) {
    await verify(await getDummyHash(), password).catch(() => false);
    return false;
  }
  try {
    return await verify(storedHash, password);
  } catch {
    return false; // malformed hash: treat as a failed sign-in, never as an error page
  }
}

/** Default first-login password for Lab Managers, Instructors, and Students. */
export const DEFAULT_INITIAL_PASSWORD = 'nxtwave';

/**
 * One-time temporary password shown once to the Central Manager (Q-17 decision 2026-12-02).
 * 16 random bytes → 22 base64url characters; the person must change it at first sign-in.
 */
export function generateTemporaryPassword(): string {
  return randomBytes(16).toString('base64url');
}

/** NIST SP 800-63B style: length only, not the NIAT ID / email, not the current password. Returns a message or null. */
export function newPasswordProblem(
  password: string,
  context: { niatId?: string | null; email?: string | null; currentPassword?: string },
): string | null {
  if (password.length < MIN_PASSWORD_LENGTH)
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (password.length > 200) return 'Use at most 200 characters.';
  if (context.niatId && password.trim().toLowerCase() === context.niatId.trim().toLowerCase())
    return "Your password can't be your NIAT ID.";
  if (context.email && password.trim().toLowerCase() === context.email.trim().toLowerCase())
    return "Your password can't be your email address.";
  if (context.currentPassword !== undefined && password === context.currentPassword)
    return 'Choose a password different from your current one.';
  return null;
}
