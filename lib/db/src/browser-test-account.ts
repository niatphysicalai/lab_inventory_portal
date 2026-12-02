/**
 * Development-only browser verification. Leaves no active QA account or plaintext credentials.
 * Does not seed inventory, weaken authentication, or run automatically.
 */
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '@/server/db/schema';
import { createDevCentralManager } from '@/server/db/seed/dev-accounts';

if (process.env.NODE_ENV === 'production') throw new Error('Development testing only.');
const file = new URL('../../../.data/browser-test-account.json', import.meta.url);
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool, { schema });
try {
  if (process.argv.includes('--cleanup')) {
    const { id } = JSON.parse(await readFile(file, 'utf8'));
    await db.update(schema.users).set({
      status: 'DEACTIVATED', deactivatedAt: new Date(), version: 2,
    }).where(eq(schema.users.id, id));
    await db.delete(schema.sessions).where(eq(schema.sessions.userId, id));
    await unlink(file);
  } else {
    const password = randomBytes(24).toString('base64url');
    const email = `migration-check-${randomBytes(5).toString('hex')}@example.test`;
    const user = await createDevCentralManager(db, { email, password, name: 'Migration verification' });
    await mkdir(new URL('../../../.data/', import.meta.url), { recursive: true });
    await writeFile(file, JSON.stringify({ id: user.id, email, password }), { mode: 0o600 });
  }
} finally {
  await pool.end();
}
