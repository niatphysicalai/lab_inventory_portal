/**
 * DEVELOPMENT ONLY: password hashing for seeded accounts and a development Central Manager.
 * The production way to create the first Central Manager is still an open product decision (Q-18, TD-07).
 */
import { randomBytes } from 'node:crypto';
import { hash } from '@node-rs/argon2';
import type { DbExecutor } from '@/server/repositories/types';
import { usersRepository } from '@/server/repositories/access/people-and-labs';

/** OWASP minimum Argon2id parameters (AUTHENTICATION.md §2). */
export const ARGON2_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

/** Initial password of every student account until they choose their own (product owner, 2026-12-07). */
export const INITIAL_STUDENT_PASSWORD = 'nxtwave';

/** A random development password (shown once by the CLI, never stored in plain text). */
export function generateDevPassword(): string {
  return `dev-${randomBytes(12).toString('base64url')}`;
}

export function assertDevelopment(env: NodeJS.ProcessEnv = process.env): void {
  if (env.NODE_ENV === 'production') {
    throw new Error(
      'Refused: development accounts and seed data are never created when NODE_ENV=production.',
    );
  }
}

/**
 * Creates a development Central Manager on a database that has none.
 * Refuses when an active Central Manager already exists (the PRD has exactly one Central Manager).
 */
export async function createDevCentralManager(
  db: DbExecutor,
  input: { niatId?: string; email?: string | null; name: string; password: string },
) {
  assertDevelopment();
  if (input.password.length < 4) throw new Error('Use a password of at least 4 characters.');
  return db.transaction(async (tx) => {
    if ((await usersRepository.countActiveCentralManagers(tx)) > 0) {
      throw new Error(
        'An active Central Manager already exists. Development setup creates only one.',
      );
    }
    return usersRepository.insertStaff(tx, {
      role: 'CENTRAL_MANAGER',
      name: input.name,
      niatId: input.niatId?.trim() || '0',
      email: input.email ?? null,
      passwordHash: await hashPassword(input.password),
      mustChangePassword: false,
    });
  });
}
