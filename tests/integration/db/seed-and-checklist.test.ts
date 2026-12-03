import { count, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { allocations, items, labs, photos, users } from '@/server/db/schema';
import { createDevCentralManager, hashPassword } from '@/server/db/seed/dev-accounts';
import { seedDevelopmentData } from '@/server/db/seed/dev-seed';
import { samplePhotoAsset, seedSamplePhotoObjects } from '@/server/db/seed/sample-photos';
import { createMemoryPhotoStore, sniffImageType } from '@/server/storage/photo-store';
import { checklistsRepository, usersRepository } from '@/server/repositories';
import { verify } from '@node-rs/argon2';
import { createTestDb, type TestDb } from '../../fixtures/test-db';

let db: TestDb;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
}, 60_000);
afterAll(() => close());

describe('development seed (five fictional campuses, D-029)', () => {
  it('loads every fixture through all constraints, triggers and the commit-time quantity check', async () => {
    const hash = await hashPassword('dev-password-for-tests');
    const result = await seedDevelopmentData(db, { centralManagerPasswordHash: hash });
    expect(result.labs).toBe(5);
    expect((await db.select({ n: count() }).from(labs))[0]?.n).toBe(5);
    const mismatched = await db.execute(sql`
      select i.id from items i left join allocations a on a.item_id = i.id
      group by i.id, i.total_quantity having coalesce(sum(a.quantity), 0) <> i.total_quantity`);
    expect(mismatched.rows).toHaveLength(0);
    const statuses = await db.selectDistinct({ s: allocations.status }).from(allocations);
    expect(statuses).toHaveLength(9);
    expect((await db.select({ n: count() }).from(items))[0]?.n).toBe(result.items);
  }, 120_000);

  it('stores the development staff password only as an Argon2id hash; students have none (D-030)', async () => {
    const cm = await usersRepository.findStaffByEmail(db, result_email());
    expect(cm?.passwordHash?.startsWith('$argon2id$')).toBe(true);
    expect(await verify(cm!.passwordHash!, 'dev-password-for-tests')).toBe(true);
    const staffWithout = await db
      .select({ n: count() })
      .from(users)
      .where(sql`${users.role} <> 'STUDENT' and ${users.passwordHash} is null`);
    expect(staffWithout).toEqual([{ n: 0 }]);
    const studentsWith = await db
      .select({ n: count() })
      .from(users)
      .where(sql`${users.role} = 'STUDENT' and ${users.passwordHash} is not null`);
    expect(studentsWith).toEqual([{ n: 0 }]);
    const notArgon = await db
      .select({ n: count() })
      .from(users)
      .where(
        sql`${users.passwordHash} is not null and ${users.passwordHash} not like '$argon2id$%'`,
      );
    expect(notArgon).toEqual([{ n: 0 }]);
  });

  it('refuses to seed a database that already has data', async () => {
    await expect(seedDevelopmentData(db, { centralManagerPasswordHash: 'x' })).rejects.toThrow(
      'already contains data',
    );
  });

  it('populates real JPEG sample photos idempotently with matching SHA-256 metadata', async () => {
    const store = createMemoryPhotoStore();
    const first = await seedSamplePhotoObjects(db, store);
    expect(first.total).toBeGreaterThan(0);
    expect(first.uploaded).toBe(first.total);
    expect(first.skipped).toBe(0);

    // Every uploaded sample photo is a valid JPEG matching its DB metadata row.
    const rows = await db.select().from(photos);
    expect(rows.length).toBe(first.total);
    for (const row of rows) {
      const bytes = await store.get(row.storageKey);
      expect(bytes).not.toBeNull();
      expect(sniffImageType(bytes!)).toBe('image/jpeg');
      const asset = samplePhotoAsset(row.step);
      expect(row.sha256).toBe(asset.sha256);
      expect(row.sizeBytes).toBe(asset.sizeBytes);
    }

    // Re-running respects write-once storage: skips all existing keys and never overwrites.
    const second = await seedSamplePhotoObjects(db, store);
    expect(second).toEqual({ uploaded: 0, skipped: first.total, total: first.total });
  });

  it('refuses a second development Central Manager', async () => {
    await expect(
      createDevCentralManager(db, {
        email: 'second@example.org',
        name: 'Second',
        password: 'long-enough-password',
      }),
    ).rejects.toThrow('already exists');
  });

  it('picks the checklist version in force on a day (later saves win, closed days keep theirs)', async () => {
    const cm = await usersRepository.findStaffByEmail(db, result_email());
    await checklistsRepository.insertVersion(db, '2030-01-10', ['A'], cm!.id);
    await checklistsRepository.insertVersion(db, '2030-01-10', ['A', 'B'], cm!.id); // second save for the same day
    expect(
      (await checklistsRepository.effectiveOn(db, '2030-01-10'))?.items.map((i) => i.label),
    ).toEqual(['A', 'B']);
    expect(
      (await checklistsRepository.effectiveOn(db, '2030-01-09'))?.items.map((i) => i.label),
    ).not.toEqual(['A', 'B']);
  });
});

describe('development Central Manager on an empty database', () => {
  it('creates exactly one, with a hashed password', async () => {
    const fresh = await createTestDb();
    const user = await createDevCentralManager(fresh.db, {
      email: 'Dev.CM@example.org',
      name: 'Dev CM',
      password: 'long-enough-password',
    });
    expect(user.email).toBe('dev.cm@example.org');
    expect(user.role).toBe('CENTRAL_MANAGER');
    await expect(
      createDevCentralManager(fresh.db, {
        email: 'x@example.org',
        name: 'X',
        password: 'long-enough-password',
      }),
    ).rejects.toThrow();
    await fresh.close();
  }, 60_000);

  it('refuses in production', async () => {
    const previous = process.env.NODE_ENV;
    (process.env as Record<string, string>).NODE_ENV = 'production';
    try {
      await expect(
        createDevCentralManager(db, {
          email: 'p@example.org',
          name: 'P',
          password: 'long-enough-password',
        }),
      ).rejects.toThrow('NODE_ENV=production');
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = previous;
    }
  });
});

function result_email() {
  return 'anjali.menon@example.org';
}
