/** Development-only fresh initialisation (D-032): refusal rules, demo-only detection, backup and reset. */
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { items, users } from '@/server/db/schema';
import {
  assertResetAllowed,
  backup,
  checkOnlyDemo,
  resetSchema,
} from '@/server/db/reset/dev-reset';
import { createTestDb } from '../../fixtures/test-db';

async function demoDb() {
  const t = await createTestDb();
  await t.db.insert(users).values([
    { role: 'CENTRAL_MANAGER', name: 'Demo CM', email: 'cm@example.org' },
    { role: 'STUDENT', name: 'Demo Student', ssoSubject: 'mock-sso-1-1', collegeId: 'X' },
  ]);
  return t;
}

describe('dev reset guards', { timeout: 120_000 }, () => {
  it('refuses deployments, production, a missing flag and a wrong confirmation', () => {
    expect(() =>
      assertResetAllowed({ REPLIT_DEPLOYMENT: '1', ALLOW_DEV_RESET: '1' }, 'db', 'db'),
    ).toThrow(/deployment/);
    expect(() =>
      assertResetAllowed({ NODE_ENV: 'production', ALLOW_DEV_RESET: '1' }, 'db', 'db'),
    ).toThrow(/production/);
    expect(() => assertResetAllowed({}, 'db', 'db')).toThrow(/ALLOW_DEV_RESET/);
    expect(() => assertResetAllowed({ ALLOW_DEV_RESET: '1' }, 'other', 'db')).toThrow(
      /--confirm db/,
    );
    expect(() => assertResetAllowed({ ALLOW_DEV_RESET: '1' }, 'db', 'db')).not.toThrow();
  });

  it('accepts a demonstration-only database', async () => {
    const t = await demoDb();
    try {
      const c = await checkOnlyDemo(t.db);
      expect(c.onlyDemo).toBe(true);
      expect(c.counts.users).toBe(2);
    } finally {
      await t.close();
    }
  });

  it('detects real staff, real students and imported items', async () => {
    const t = await demoDb();
    try {
      await t.db
        .insert(users)
        .values({ role: 'LAB_ASSOCIATE', name: 'Real', email: 'someone@company.invalid' });
      expect((await checkOnlyDemo(t.db)).realStaff).toBe(1);
      await t.db
        .insert(users)
        .values({ role: 'STUDENT', name: 'Real S', ssoSubject: 'real-sso', collegeId: 'X' });
      const c = await checkOnlyDemo(t.db);
      expect(c.realStudents).toBe(1);
      expect(c.onlyDemo).toBe(false);
    } finally {
      await t.close();
    }
    const t2 = await demoDb();
    try {
      const [cm] = await t2.db
        .select()
        .from(users)
        .where(sql`role = 'CENTRAL_MANAGER'`);
      await t2.db.execute(sql`set session_replication_role = replica`);
      await t2.db.insert(items).values({
        name: 'Imported',
        unitCostPaise: 0,
        totalQuantity: 1,
        createdById: cm!.id,
        extra: { importBatch: 'b' },
      });
      await t2.db.execute(sql`set session_replication_role = origin`);
      expect((await checkOnlyDemo(t2.db)).importedItems).toBe(1);
    } finally {
      await t2.close();
    }
  });

  it('writes a non-empty backup outside the repository, then re-initialises the schema empty', async () => {
    const t = await demoDb();
    try {
      const dir = mkdtempSync(join(tmpdir(), 'reset-'));
      await expect(
        backup(t.db, 'postgres://invalid', process.cwd(), process.cwd()),
      ).rejects.toThrow(/outside/);
      const file = await backup(t.db, 'postgres://invalid-host-for-test/db', dir, process.cwd());
      expect(existsSync(file)).toBe(true);
      expect(readFileSync(file, 'utf8')).toContain('cm@example.org');
      await resetSchema(t.db);
      const left = await t.db.execute(
        sql`select count(*)::int as n from information_schema.tables where table_schema = 'public'`,
      );
      expect((left.rows[0] as { n: number }).n).toBe(0);
    } finally {
      await t.close();
    }
  });
});
