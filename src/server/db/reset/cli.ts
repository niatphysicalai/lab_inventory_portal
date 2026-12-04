/**
 * npm run db:reset-dev -- --check                       read-only: does the database hold only demonstration data?
 * ALLOW_DEV_RESET=1 npm run db:reset-dev -- --confirm <database name> [--backup-dir <dir outside the repo>]
 *
 * Development only (D-032). Backs up, then re-initialises the database empty; run `npm run db:migrate` afterwards.
 * See src/server/db/reset/dev-reset.ts for every refusal rule.
 */
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '@/server/db/schema';
import {
  assertResetAllowed,
  backup,
  checkOnlyDemo,
  defaultBackupDir,
  resetSchema,
} from '@/server/db/reset/dev-reset';

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

async function main() {
  const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required.');
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema });
  try {
    const check = await checkOnlyDemo(db);
    const nonEmpty = Object.entries(check.counts).filter(([, n]) => n > 0);
    console.log(`Database: ${check.database}`);
    console.log(`Tables with rows: ${nonEmpty.map(([t, n]) => `${t}=${n}`).join(', ') || 'none'}`);
    console.log(
      `Real staff accounts: ${check.realStaff} · real students: ${check.realStudents} · imported real items: ${check.importedItems}`,
    );
    console.log(check.onlyDemo ? 'Only demonstration data found.' : 'NOT only demonstration data.');
    if (process.argv.includes('--check')) return;
    assertResetAllowed(process.env, arg('confirm'), check.database);
    if (!check.onlyDemo)
      throw new Error(
        'Refused: this database contains records that are not demonstration data. Nothing was changed.',
      );
    const file = await backup(db, url, arg('backup-dir') ?? defaultBackupDir(), process.cwd());
    console.log(`Backup written: ${file}`);
    await resetSchema(db);
    console.log('Database re-initialised (empty). Next: npm run db:migrate');
  } finally {
    await pool.end();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
