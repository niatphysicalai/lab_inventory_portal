/**
 * Stock page grouped by product (CM refinement): the real service on the five-campus development data in PGlite.
 */
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { StockGroupView, StockGroupsQueryInput } from '@/data-access/views-stock';
import { createMockDb } from '@/mocks/fixtures';
import { createMockDataSource } from '@/mocks/mock-source';
import { seedDevelopmentData } from '@/server/db/seed/dev-seed';
import { usersRepository } from '@/server/repositories';
import type { ServiceDeps } from '@/server/services';
import { stockService } from '@/server/services';
import { stockGroupsService } from '@/server/services/stock/stock-groups-service';
import { createTestDb, type TestDb } from '../../fixtures/test-db';
import { contextFor } from '../../unit/services/helpers';

let db: TestDb;
let close: () => Promise<void>;
let deps: ServiceDeps;
let cm: ReturnType<typeof contextFor>;
let labIds: Record<string, string>;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await seedDevelopmentData(db, { centralManagerPasswordHash: 'not-used-in-this-test' });
  const user = await usersRepository.findStaffByEmail(db, 'anjali.menon@example.org');
  cm = contextFor({ id: user!.id, role: 'CENTRAL_MANAGER', name: user!.name }, { kind: 'ALL' });
  deps = { db, clock: () => new Date(), log: () => {} };
  const rows = await db.execute<{ id: string; name: string }>(sql`select id, name from labs`);
  labIds = Object.fromEntries(rows.rows.map((r) => [r.name, r.id]));
}, 120_000);
afterAll(() => close());

const list = (q: StockGroupsQueryInput = {}) =>
  stockGroupsService.list(deps, cm, { pageSize: 100, ...q });
const byName = (groups: StockGroupView[], name: string) => groups.find((g) => g.name === name)!;

describe('stock grouped by product', () => {
  it('lists every product once, and allocation sums equal item totals', async () => {
    const all = await list();
    expect(all.filtered).toBe(false);
    const totals = await db.execute<{ id: string; total_quantity: number }>(
      sql`select id, total_quantity from items`,
    );
    const seen = new Set<string>();
    for (const g of all.data) {
      expect(g.allocations.reduce((n, a) => n + a.quantity, 0)).toBe(g.totalQuantity);
      expect(g.matchingQuantity).toBe(g.totalQuantity);
      expect(g.allocations).toHaveLength(g.allocationCount);
      for (const a of g.allocations) seen.add(a.itemId);
    }
    expect(seen.size).toBe(totals.rows.length);
    const sumItems = totals.rows.reduce((n, r) => n + Number(r.total_quantity), 0);
    expect(all.data.reduce((n, g) => n + g.totalQuantity, 0)).toBe(sumItems);
    // Ordered by name, one row per product.
    const names = all.data.map((g) => g.name.toLowerCase());
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(new Set(all.data.map((g) => g.key)).size).toBe(all.data.length);
  });

  it('splits Arduino Uno R4 into separate allocations across campuses, students and movements', async () => {
    const arduino = byName((await list({ q: 'Arduino Uno R4' })).data, 'Arduino Uno R4');
    expect(arduino.totalQuantity).toBe(120);
    expect(arduino.serialized).toBe(false);
    expect(arduino.itemId).not.toBeNull();
    // Available = With Central Manager (40) + In lab (20 + 15 + 12 + 8 + 5).
    expect(arduino.availableQuantity).toBe(100);
    // Central Store + five campuses.
    expect(arduino.locationCount).toBe(6);
    const statuses = new Set(arduino.allocations.map((a) => a.status));
    for (const s of [
      'WITH_CENTRAL_MANAGER',
      'IN_LAB',
      'WITH_STUDENT',
      'IN_TRANSIT',
      'RESERVED_FOR_TRANSFER',
    ] as const)
      expect(statuses.has(s), s).toBe(true);
    const withStudents = arduino.allocations.filter((a) => a.status === 'WITH_STUDENT');
    expect(withStudents.length).toBeGreaterThanOrEqual(3);
    expect(new Set(withStudents.map((a) => a.responsible.id)).size).toBe(withStudents.length);
    for (const a of withStudents) expect(a.responsible.role).toBe('STUDENT');
    const transit = arduino.allocations.find((a) => a.status === 'IN_TRANSIT')!;
    expect(transit.place).toEqual({ kind: 'LAB', id: labIds['Pune Lab'], name: 'Pune Lab' });
    expect(transit.from).toEqual({ kind: 'CENTRAL' });
    expect(transit.responsible.role).toBe('CENTRAL_MANAGER'); // sender stays responsible
    const reserved = arduino.allocations.find((a) => a.status === 'RESERVED_FOR_TRANSFER')!;
    expect(reserved.place).toMatchObject({ kind: 'LAB', name: 'Jaipur Lab' });
    expect(reserved.to).toMatchObject({ kind: 'LAB', name: 'Hyderabad Lab' });
    expect(reserved.responsible.role).toBe('LAB_ASSOCIATE');
  });

  it('groups serialized units by product and keeps each unit as its own allocation', async () => {
    const pi = byName((await list()).data, 'Raspberry Pi 5 (8 GB)');
    expect(pi.serialized).toBe(true);
    expect(pi.itemId).toBeNull();
    expect(pi.unitCostPaise).toBeGreaterThan(500_000);
    expect(pi.allocations.every((a) => a.quantity === 1 && a.serialOrTag)).toBe(true);
    expect(new Set(pi.allocations.map((a) => a.serialOrTag)).size).toBe(pi.allocations.length);
    expect(new Set(pi.allocations.map((a) => a.itemId)).size).toBe(pi.allocations.length);
    expect(pi.allocations.some((a) => a.status === 'RESERVED_FOR_STUDENT')).toBe(true);
    expect(pi.totalQuantity).toBe(pi.allocations.length);
  });

  it('filters allocations by status and reports matching X of Y', async () => {
    const r = await list({ status: 'FLAGGED' });
    expect(r.filtered).toBe(true);
    expect(r.data.length).toBeGreaterThan(0);
    for (const g of r.data) {
      expect(g.allocations.every((a) => a.status === 'FLAGGED')).toBe(true);
      expect(g.matchingQuantity).toBe(g.allocations.reduce((n, a) => n + a.quantity, 0));
      expect(g.matchingQuantity).toBeLessThan(g.totalQuantity);
    }
    const ultra = byName(r.data, 'Ultrasonic sensor HC-SR04');
    expect(ultra.matchingQuantity).toBe(2);
    // Flagged stays with the sender until the Central Manager decides.
    expect(ultra.allocations[0]!.responsible.role).toBe('CENTRAL_MANAGER');
  });

  it('filters by location: the Central Store and a lab (including movements from and to it)', async () => {
    const central = await list({ location: 'central' });
    for (const g of central.data)
      for (const a of g.allocations)
        expect(
          a.status === 'WITH_CENTRAL_MANAGER' ||
            (a.status === 'IN_TRANSIT' &&
              (a.from?.kind === 'CENTRAL' || a.place.kind === 'CENTRAL')),
        ).toBe(true);
    expect(central.data.some((g) => g.allocations.some((a) => a.status === 'IN_TRANSIT'))).toBe(
      true,
    );

    const puneId = labIds['Pune Lab']!;
    const pune = await list({ location: puneId });
    const touches = (p: { kind: string; id?: string } | null) =>
      p?.kind === 'LAB' && p.id === puneId;
    for (const g of pune.data)
      for (const a of g.allocations) expect(touches(a.place) || touches(a.from)).toBe(true);
    // The Central Store shipment on its way to Pune is included.
    expect(
      byName(pune.data, 'Arduino Uno R4').allocations.some((a) => a.status === 'IN_TRANSIT'),
    ).toBe(true);

    const both = await list({ location: puneId, status: 'WITH_STUDENT' });
    for (const g of both.data)
      for (const a of g.allocations) {
        expect(a.status).toBe('WITH_STUDENT');
        expect(touches(a.place)).toBe(true);
      }
    expect(both.data.length).toBeGreaterThan(0);
  });

  it('a serial search returns the product with only the matching unit, opened', async () => {
    const all = await list();
    const pi = byName(all.data, 'Raspberry Pi 5 (8 GB)');
    const unit = pi.allocations[1]!;
    const r = await list({ q: unit.serialOrTag!.toLowerCase() });
    expect(r.data).toHaveLength(1);
    const g = r.data[0]!;
    expect(g.key).toBe(pi.key);
    expect(g.matchedBySerial).toBe(true);
    expect(g.allocations.map((a) => a.allocationId)).toEqual([unit.allocationId]);
    expect(g.matchingQuantity).toBe(1);
    expect(g.totalQuantity).toBe(pi.totalQuantity);
    // A name search matches every allocation and does not count as a serial match.
    const byNameSearch = await list({ q: 'raspberry' });
    expect(byName(byNameSearch.data, 'Raspberry Pi 5 (8 GB)').matchedBySerial).toBe(false);
    expect(byName(byNameSearch.data, 'Raspberry Pi 5 (8 GB)').allocations).toHaveLength(
      pi.allocations.length,
    );
  });

  it('paginates at product level', async () => {
    const all = await list();
    const first = await stockGroupsService.list(deps, cm, { page: 1, pageSize: 5 });
    const second = await stockGroupsService.list(deps, cm, { page: 2, pageSize: 5 });
    expect(first.page.total).toBe(all.data.length);
    expect(first.data.map((g) => g.key)).toEqual(all.data.slice(0, 5).map((g) => g.key));
    expect(second.data.map((g) => g.key)).toEqual(all.data.slice(5, 10).map((g) => g.key));
    const beyond = await stockGroupsService.list(deps, cm, { page: 99, pageSize: 5 });
    expect(beyond.data).toHaveLength(0);
    expect(beyond.page.total).toBe(all.data.length);
  });

  it('matches the mock test double on the same fixtures', async () => {
    const mock = createMockDataSource(createMockDb());
    for (const q of [{}, { status: 'IN_LAB' as const }, { location: 'central' }, { q: 'servo' }]) {
      const [real, fake] = await Promise.all([
        list(q),
        mock.listStockGroups({ pageSize: 100, ...q }),
      ]);
      const summary = (gs: StockGroupView[]) =>
        gs.map((g) => [
          g.key,
          g.totalQuantity,
          g.availableQuantity,
          g.locationCount,
          g.matchingQuantity,
        ]);
      expect(summary(fake.data)).toEqual(summary(real.data));
    }
  });

  it('only merges serialized units with exactly the same name (case and spacing aside) and cost', async () => {
    const create = (name: string, serialOrTag: string, unitCostPaise: number) =>
      stockService.createItem(
        deps,
        cm,
        { name, quantity: 1, unitCostPaise, serialOrTag },
        randomUUID(),
      );
    for (const r of [
      await create('Test Scope X1', 'TSX-1', 600_000),
      await create('  test  scope x1 ', 'TSX-2', 600_000), // same product
      await create('Test Scope X1 Pro', 'TSX-3', 600_000), // looks similar: separate
      await create('Test Scope X1', 'TSX-4', 650_000), // different cost: separate
    ])
      expect(r.ok).toBe(true);
    const r = await list({ q: 'scope x1' });
    const groups = r.data.map((g) => ({
      units: g.allocations.map((a) => a.serialOrTag).sort(),
      cost: g.unitCostPaise,
    }));
    expect(groups).toHaveLength(3);
    expect(groups).toContainEqual({ units: ['TSX-1', 'TSX-2'], cost: 600_000 });
    expect(groups).toContainEqual({ units: ['TSX-3'], cost: 600_000 });
    expect(groups).toContainEqual({ units: ['TSX-4'], cost: 650_000 });
    // Quantity-tracked items with the same name stay separate products (grouped by item id).
    for (const k of [1, 2])
      expect(
        (
          await stockService.createItem(
            deps,
            cm,
            { name: 'Test cable pack', quantity: k * 5, unitCostPaise: 1_000 },
            randomUUID(),
          )
        ).ok,
      ).toBe(true);
    const cables = (await list({ q: 'Test cable pack' })).data;
    expect(cables.map((g) => g.totalQuantity).sort((a, b) => a - b)).toEqual([5, 10]);
  });

  it('requires the Central Manager stock permission', async () => {
    const la = contextFor(
      { id: randomUUID(), role: 'STUDENT', name: 'Someone' },
      { kind: 'STUDENT_LAB', labId: labIds['Pune Lab']!, labActive: true },
    );
    await expect(stockGroupsService.list(deps, la, {})).rejects.toThrow();
  });
});
