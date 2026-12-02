/**
 * Real-PostgreSQL concurrency suite (npm run test:db). Needs TEST_DATABASE_URL pointing at a THROWAWAY database whose
 * name contains "test"; migrations are applied to it. Skipped when the variable is not set (PGlite, used by the
 * integration tests, has a single connection and cannot show two sessions blocking each other).
 */
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as schema from '@/server/db/schema';
import { activeCentralManager } from './shared-cm';
import { allocationsRepository, ConflictError, itemsRepository } from '@/server/repositories';

const url = process.env.TEST_DATABASE_URL;
const safe = !!url && /test/i.test(new URL(url).pathname);

describe.skipIf(!safe)('real PostgreSQL: two sessions competing for the same stock', () => {
  let poolA: Pool;
  let poolB: Pool;
  let cmId: string;

  beforeAll(async () => {
    poolA = new Pool({ connectionString: url, max: 2 });
    poolB = new Pool({ connectionString: url, max: 2 });
    await migrate(drizzle(poolA), { migrationsFolder: 'db/migrations' });
    const db = drizzle(poolA, { schema });
    cmId = (await activeCentralManager(db)).id;
  }, 120_000);

  afterAll(async () => {
    await poolA?.end();
    await poolB?.end();
  });

  it('the second session waits on the row lock, then fails with ITEM_CHANGED; totals stay exact', async () => {
    const dbA = drizzle(poolA, { schema });
    const dbB = drizzle(poolB, { schema });
    const placement = {
      status: 'WITH_CENTRAL_MANAGER' as const,
      responsibleUserId: cmId,
      labId: null,
      destinationLabId: null,
      shipmentId: null,
      studentRequestId: null,
      studentId: null,
    };
    const { item, allocation } = await dbA.transaction((tx) =>
      itemsRepository.insertWithAllocation(
        tx,
        {
          name: 'Race sensor',
          unitCostPaise: 100,
          serialOrTag: null,
          totalQuantity: 100,
          createdById: cmId,
        },
        placement,
      ),
    );

    let releaseA!: () => void;
    const holdA = new Promise<void>((r) => (releaseA = r));
    let lockedA!: () => void;
    const aHasLock = new Promise<void>((r) => (lockedA = r));

    const first = dbA.transaction(async (tx) => {
      await allocationsRepository.moveQuantity(tx, {
        allocationId: allocation.id,
        expectedVersion: allocation.version,
        quantity: 30,
        to: placement,
      });
      lockedA();
      await holdA; // keep the row lock while session B tries
    });
    await aHasLock;
    const startedB = Date.now();
    const second = dbB.transaction((tx) =>
      allocationsRepository.moveQuantity(tx, {
        allocationId: allocation.id,
        expectedVersion: allocation.version,
        quantity: 40,
        to: placement,
      }),
    );
    setTimeout(() => releaseA(), 300);
    await first;
    await expect(second).rejects.toBeInstanceOf(ConflictError);
    expect(Date.now() - startedB).toBeGreaterThanOrEqual(250); // B really waited for A's lock

    const rows = await allocationsRepository.listByItem(dbA, item.id);
    expect(rows.reduce((s, r) => s + r.quantity, 0)).toBe(100);
  }, 60_000);
});

if (!safe) {
  describe('real PostgreSQL concurrency suite', () => {
    it.skip('set TEST_DATABASE_URL to a throwaway database whose name contains "test" to run it', () => {});
  });
}
