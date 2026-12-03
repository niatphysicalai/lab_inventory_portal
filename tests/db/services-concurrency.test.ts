/**
 * Real-PostgreSQL concurrency for the application services (npm run test:db). Needs TEST_DATABASE_URL pointing at
 * a THROWAWAY database whose name contains "test". Skipped otherwise (PGlite has a single connection).
 * Two sessions on separate pools send the same stock at the same moment (exactly one wins), and a double-clicked
 * receipt arrives twice with the same idempotency key (applied once, replayed once).
 */
import { randomUUID } from 'node:crypto';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AuthContext } from '@/contracts/auth/context';
import { ROLE_PERMISSIONS } from '@/contracts/auth/permissions';
import * as schema from '@/server/db/schema';
import { activeCentralManager } from './shared-cm';
import { allocationsRepository } from '@/server/repositories';
import { shipmentsService, stockService, type ServiceDeps } from '@/server/services';

const url = process.env.TEST_DATABASE_URL;
const safe = !!url && /test/i.test(new URL(url).pathname);

const ctxFor = (
  id: string,
  role: 'CENTRAL_MANAGER' | 'LAB_ASSOCIATE',
  scope: AuthContext['labScope'],
): AuthContext => ({
  userId: id,
  role,
  name: role,
  sessionId: randomUUID(),
  labScope: scope,
  permissions: new Set(ROLE_PERMISSIONS[role]),
  requestId: randomUUID(),
});

describe.skipIf(!safe)('real PostgreSQL: services under simultaneous commands', () => {
  let poolA: Pool;
  let poolB: Pool;
  let depsA: ServiceDeps;
  let depsB: ServiceDeps;
  let cm: AuthContext;
  let la: AuthContext;
  let labId: string;

  beforeAll(async () => {
    poolA = new Pool({ connectionString: url, max: 4 });
    poolB = new Pool({ connectionString: url, max: 4 });
    await migrate(drizzle(poolA), { migrationsFolder: 'db/migrations' });
    const db = drizzle(poolA, { schema });
    const tag = randomUUID().slice(0, 8);
    const cmRow = await activeCentralManager(db);
    const [laRow] = await db
      .insert(schema.users)
      .values({ role: 'LAB_ASSOCIATE', name: 'Race LA', email: `la-${tag}@example.org` })
      .returning();
    const [lab] = await db
      .insert(schema.labs)
      .values({
        name: `Race lab ${tag}`,
        location: 'X',
        collegeKey: `RACE-${tag}`,
        collegeName: 'Race',
        labAssociateId: laRow!.id,
      })
      .returning();
    labId = lab!.id;
    cm = ctxFor(cmRow!.id, 'CENTRAL_MANAGER', { kind: 'ALL' });
    la = ctxFor(laRow!.id, 'LAB_ASSOCIATE', { kind: 'LABS', labIds: [labId] });
    depsA = { db: drizzle(poolA, { schema }) };
    depsB = { db: drizzle(poolB, { schema }) };
  }, 120_000);

  afterAll(async () => {
    await poolA?.end();
    await poolB?.end();
  });

  it('two simultaneous shipments of the same stock: one succeeds, one gets ITEM_CHANGED', async () => {
    const item = await stockService.createItem(
      depsA,
      cm,
      { name: 'Race servo', quantity: 10, unitCostPaise: 100 },
      randomUUID(),
    );
    expect(item.ok).toBe(true);
    if (!item.ok) return;
    const [alloc] = await allocationsRepository.listByItem(depsA.db, item.data.id);
    const body = {
      toLabId: labId,
      lines: [{ allocationId: alloc!.id, expectedVersion: 1, quantity: 6 }],
    };
    const results = await Promise.all([
      shipmentsService.create(depsA, cm, body, randomUUID()),
      shipmentsService.create(depsB, cm, body, randomUUID()),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({
      ok: false,
      error: { code: 'ITEM_CHANGED' },
    });
    expect(await allocationsRepository.quantitiesByStatus(depsA.db, item.data.id)).toEqual({
      WITH_CENTRAL_MANAGER: 4,
      IN_TRANSIT: 6,
    });
  });

  it('a double-clicked acceptance (same key, two sessions) applies once and replays', async () => {
    const item = await stockService.createItem(
      depsA,
      cm,
      { name: 'Race wheel', quantity: 2, unitCostPaise: 100, destinationLabId: labId },
      randomUUID(),
    );
    if (!item.ok) throw new Error(JSON.stringify(item.error));
    const shipment = await shipmentsService.get(depsA, cm, item.data.shipmentId!);
    const body = {
      expectedVersion: shipment!.version,
      lines: [{ shipmentLineId: shipment!.lines[0]!.id, quantityAccepted: 2, quantityFlagged: 0 }],
    };
    const k = randomUUID();
    const [a, b] = await Promise.all([
      shipmentsService.receive(depsA, la, shipment!.id, body, k),
      shipmentsService.receive(depsB, la, shipment!.id, body, k),
    ]);
    expect(a.ok && b.ok).toBe(true);
    expect([a, b].filter((r) => r.ok && r.replayed)).toHaveLength(1);
    expect(await allocationsRepository.quantitiesByStatus(depsA.db, item.data.id)).toEqual({
      IN_LAB: 2,
    });
  });
});
