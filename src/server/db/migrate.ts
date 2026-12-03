/**
 * Applies committed SQL migrations from db/migrations (idempotent). Run with `npm run db:migrate`.
 * Executed as a standalone script (tsx), so it does not import 'server-only' modules.
 *
 * Runs as the table OWNER: MIGRATION_DATABASE_URL, or DATABASE_URL when no separate owner is configured.
 * Afterwards it re-applies db/roles/restricted-app-role.sql, so the restricted runtime role (if it exists) has
 * exactly the grants it needs on every table, including tables added by this migration (security audit S1).
 */
import { readFile } from 'node:fs/promises';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

async function main(): Promise<void> {
  const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) {
    throw new Error('MIGRATION_DATABASE_URL or DATABASE_URL is required to run migrations.');
  }
  // Say where the migration goes (host and database only, never the password), so an operator running it
  // against production from the Replit Shell can see the target before anything changes.
  const target = new URL(url);
  console.log(
    `Migrating ${target.hostname}${target.pathname} as ${target.username || '(default user)'}`,
  );
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await migrate(drizzle(pool), { migrationsFolder: 'db/migrations' });
    console.log('Migrations applied.');
    const grants = await readFile('db/roles/restricted-app-role.sql', 'utf8');
    const client = await pool.connect();
    try {
      const notices: string[] = [];
      client.on('notice', (n) => notices.push(n.message ?? ''));
      await client.query(grants);
      console.log(
        notices.some((n) => n.includes('does not exist'))
          ? 'Restricted role lab_portal_app not found: grants skipped (the app is using the owner login).'
          : 'Restricted role lab_portal_app: grants applied.',
      );
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
