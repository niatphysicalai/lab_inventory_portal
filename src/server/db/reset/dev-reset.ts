/**
 * DEVELOPMENT-ONLY fresh initialisation of a database that holds only fictional demonstration data (D-032).
 *
 * The permanent-history protections (append-only triggers) are deliberately NOT bypassed row by row: instead the
 * whole `public` schema (and the migration journal) is dropped and recreated empty, and `npm run db:migrate` then
 * rebuilds every table, constraint, trigger and grant exactly as in any new database.
 *
 * It refuses unless ALL of these hold:
 * - not a Replit deployment (REPLIT_DEPLOYMENT unset), NODE_ENV is not production, ALLOW_DEV_RESET=1;
 * - `--confirm <database name>` equals the connected database's name;
 * - every staff account is a demonstration account (email ends with @example.org) and every student is a demo SSO
 *   identity (sso_subject starts with "mock-sso-"); no item came from a real-data import (items.extra.importBatch).
 *   Every other record (labs, stock, requests, history, photos…) was necessarily created by one of those accounts.
 * - a backup was written and is non-empty (pg_dump custom format, or a JSON export of every table if pg_dump is
 *   unavailable) in a folder OUTSIDE the repository.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { sql } from 'drizzle-orm';
import type { DbExecutor } from '@/server/repositories/types';

export interface DemoCheck {
  database: string;
  realStaff: number;
  realStudents: number;
  importedItems: number;
  counts: Record<string, number>;
  onlyDemo: boolean;
}

const rows = async <T>(db: DbExecutor, q: ReturnType<typeof sql>): Promise<T[]> =>
  ((await db.execute(q)) as unknown as { rows: T[] }).rows;

/** Read-only: does this database hold only fictional demonstration data? */
export async function checkOnlyDemo(db: DbExecutor): Promise<DemoCheck> {
  const [dbRow] = await rows<{ db: string }>(db, sql`select current_database() as db`);
  const tables = await rows<{ t: string }>(
    db,
    sql`select table_name as t from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`,
  );
  const counts: Record<string, number> = {};
  for (const { t } of tables) {
    const [c] = await rows<{ n: number }>(
      db,
      sql.raw(`select count(*)::int as n from "${t.replace(/"/g, '')}"`),
    );
    counts[t] = c?.n ?? 0;
  }
  const has = (t: string) => t in counts;
  const [staff] = has('users')
    ? await rows<{ n: number }>(
        db,
        sql`select count(*)::int as n from users where role <> 'STUDENT' and (email is null or lower(email) not like '%@example.org')`,
      )
    : [{ n: 0 }];
  const [students] = has('users')
    ? await rows<{ n: number }>(
        db,
        sql`select count(*)::int as n from users where role = 'STUDENT' and (sso_subject is null or sso_subject not like 'mock-sso-%')`,
      )
    : [{ n: 0 }];
  const [imported] = has('items')
    ? await rows<{ n: number }>(
        db,
        sql`select count(*)::int as n from items where extra ? 'importBatch'`,
      )
    : [{ n: 0 }];
  const realStaff = staff?.n ?? 0;
  const realStudents = students?.n ?? 0;
  const importedItems = imported?.n ?? 0;
  return {
    database: dbRow?.db ?? '',
    realStaff,
    realStudents,
    importedItems,
    counts,
    onlyDemo: realStaff === 0 && realStudents === 0 && importedItems === 0,
  };
}

export function assertResetAllowed(
  env: Record<string, string | undefined>,
  confirm: string | undefined,
  database: string,
) {
  if (env.REPLIT_DEPLOYMENT) throw new Error('Refused: this is a Replit deployment (production).');
  if (env.NODE_ENV === 'production') throw new Error('Refused: NODE_ENV is production.');
  if (env.ALLOW_DEV_RESET !== '1')
    throw new Error(
      'Refused: set ALLOW_DEV_RESET=1 inline to confirm this is a development database.',
    );
  if (!confirm || confirm !== database)
    throw new Error(
      `Refused: pass --confirm ${database} (the connected database's name) to confirm.`,
    );
}

/** Writes a recoverable backup outside the repository; returns its path. Throws if it could not be written. */
export async function backup(
  db: DbExecutor,
  url: string,
  dir: string,
  repoRoot: string,
): Promise<string> {
  const abs = resolve(dir);
  if (abs === resolve(repoRoot) || abs.startsWith(resolve(repoRoot) + sep))
    throw new Error('Refused: the backup folder must be outside the repository.');
  mkdirSync(abs, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dumpPath = join(abs, `pre-reset-${stamp}.dump`);
  const r = spawnSync('pg_dump', ['--format=custom', '--no-owner', `--file=${dumpPath}`, url], {
    encoding: 'utf8',
  });
  if (r.status === 0 && statSync(dumpPath, { throwIfNoEntry: false })?.size) return dumpPath;
  // Fallback: JSON export of every table (data only; schema comes from the migrations in the repository).
  const jsonPath = join(abs, `pre-reset-${stamp}.json`);
  const tables = await rows<{ t: string }>(
    db,
    sql`select table_name as t from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`,
  );
  const out: Record<string, unknown[]> = {};
  for (const { t } of tables)
    out[t] = await rows(db, sql.raw(`select * from "${t.replace(/"/g, '')}"`));
  writeFileSync(jsonPath, JSON.stringify({ createdAt: new Date().toISOString(), tables: out }));
  if (!statSync(jsonPath).size) throw new Error('Backup failed: the backup file is empty.');
  return jsonPath;
}

export async function resetSchema(db: DbExecutor) {
  await db.transaction(async (tx) => {
    await tx.execute(sql`drop schema public cascade`);
    await tx.execute(sql`create schema public`);
    await tx.execute(sql`drop schema if exists drizzle cascade`);
  });
}

export const defaultBackupDir = () => join(homedir(), 'nxtwave-backups');
