/**
 * Operator-only creation of the first Central Manager (Q-18 / TD-07, product-owner decision 2026-12-02).
 * Run from a shell by whoever deploys (`npm run bootstrap:cm -- --email … --name …`). Not reachable over HTTP.
 * - Refuses if an active Central Manager already exists (the PRD has one Central Manager).
 * - Generates a random temporary password, prints it ONCE, stores only its Argon2id hash.
 * - The account must change the password at first sign-in.
 */
import { usersRepository, type DbExecutor } from '@/server/repositories';
import { generateTemporaryPassword, hashPassword } from '@/server/auth/password';

export async function bootstrapCentralManager(
  db: DbExecutor,
  input: { email: string; name: string },
): Promise<{ id: string; email: string; temporaryPassword: string }> {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Give a valid --email.');
  if (!name) throw new Error('Give a --name.');
  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);
  return db.transaction(async (tx) => {
    if ((await usersRepository.countActiveCentralManagers(tx)) > 0)
      throw new Error('Refused: an active Central Manager already exists.');
    if (await usersRepository.findStaffByEmail(tx, email))
      throw new Error('Refused: this email is already used by another account.');
    const user = await usersRepository.insertStaff(tx, {
      name,
      email,
      role: 'CENTRAL_MANAGER',
      passwordHash,
      mustChangePassword: true,
    });
    return { id: user.id, email, temporaryPassword };
  });
}
