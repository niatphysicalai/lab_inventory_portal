import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

/** Preserve the imported schema and integrity triggers, including on first deployment. */
export async function runMigrations(migrationsFolder: string): Promise<void> {
  const url = new URL(process.env.DATABASE_URL!);
  url.hostname = url.hostname.replace('-pooler.', '.');
  const client = new pg.Client({ connectionString: url.toString() });
  await client.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [727001]);
    await migrate(drizzle(client), { migrationsFolder });
  } finally {
    await client.end();
  }
}
