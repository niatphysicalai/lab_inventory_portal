/**
 * Database setup CLI (run via `tsx`; no mock users or demo labs):
 *   npm run db:setup-cm          Creates the single Central Manager account (NIAT ID: 0, password: admin)
 *   npm run db:attach:item-images  Matches catalog images from `public/component-images` to items in DB
 */
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '@/server/db/schema';
import { assertDevelopment, createDevCentralManager } from '@/server/db/seed/dev-accounts';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  const command = process.argv[2] ?? 'setup-cm';
  if (command !== 'setup-cm' && command !== 'dev-cm') {
    throw new Error('Unknown command. Use "setup-cm".');
  }

  assertDevelopment();
  if ((process.env.APP_ORIGIN ?? '').startsWith('https://')) {
    throw new Error('Refused: APP_ORIGIN is https, which looks like a live deployment.');
  }

  const url = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL (or MIGRATION_DATABASE_URL) is required.');

  const niatId = arg('niat-id') ?? '0';
  const name = arg('name') ?? 'Central Manager';
  const email = arg('email') ?? null;
  const password = process.env.CM_INITIAL_PASSWORD ?? process.env.DEV_CM_PASSWORD ?? 'admin';

  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema });

  try {
    const user = await createDevCentralManager(db, { niatId, email, name, password });
    console.log(
      `Created Central Manager: name="${user.name}", NIAT ID="${user.niatId}", password="${password}".`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
