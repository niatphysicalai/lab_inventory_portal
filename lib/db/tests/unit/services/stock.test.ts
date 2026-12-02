import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { historyLines, items } from '@/server/db/schema';
import { stockService } from '@/server/services';
import { allocationsOf, createStock, failsWith, key, ok, setup, type Env } from './helpers';

// Each test runs real transactions on a fresh in-process PostgreSQL; allow for a busy machine.
vi.setConfig({ testTimeout: 30_000 });

let env: Env;
// Starting PGlite and migrating can be slow when many test files start at once.
beforeEach(async () => {
  env = await setup();
}, 60_000);
afterEach(async () => {
  await env.close();
}, 60_000);

describe('stock service', () => {
  it('creates one item With Central Manager and writes one creation history line (FR-06)', async () => {
    const { item, allocation } = await createStock(env, 'Arduino Uno', 12, 45_000);
    expect(item).toMatchObject({ name: 'Arduino Uno', totalQuantity: 12, unitCostPaise: 45_000 });
    expect(allocation).toMatchObject({
      status: 'WITH_CENTRAL_MANAGER',
      quantity: 12,
      responsibleUserId: env.people.cm.id,
    });
    const lines = await env.db.select().from(historyLines).where(eq(historyLines.itemId, item.id));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      eventType: 'STOCK_CREATED',
      toStatus: 'WITH_CENTRAL_MANAGER',
      quantity: 12,
    });
  });

  it('imports a valid file atomically', async () => {
    const r = ok(
      await stockService.importStock(
        env.deps,
        env.ctx.cm,
        {
          rows: [
            { name: 'Servo', quantity: 40, unitCostPaise: 25_000 },
            { name: 'Oscilloscope', quantity: 1, unitCostPaise: 2_500_000, serialOrTag: 'OSC-001' },
          ],
        },
        key(),
      ),
    );
    expect(r.createdItems).toBe(2);
    expect(await env.db.select().from(items)).toHaveLength(2);
  });

  it('refuses the whole file when any row is invalid, reports every row, and saves nothing', async () => {
    await createStock(env, 'Existing scope', 1, 100, 'SN-9');
    const r = await stockService.importStock(
      env.deps,
      env.ctx.cm,
      {
        rows: [
          { name: 'Good row', quantity: 5, unitCostPaise: 100 },
          { name: '', quantity: 0, unitCostPaise: 100 },
          { name: 'Dup in DB', quantity: 1, unitCostPaise: 100, serialOrTag: 'sn-9' },
        ],
      },
      key(),
    );
    const error = failsWith(r, 'VALIDATION_FAILED')!;
    expect(error.message).toMatch(/Nothing was saved/);
    expect(error.rowErrors!.map((e) => e.row)).toEqual(expect.arrayContaining([2, 3]));
    expect(error.rowErrors!.some((e) => e.row === 1)).toBe(false);
    expect(await env.db.select().from(items)).toHaveLength(1); // only the pre-existing item
  });

  it('previews an import without saving (CA-10)', async () => {
    const r = await stockService.previewImport(env.deps, env.ctx.cm, {
      rows: [{ name: 'Wire', quantity: 100, unitCostPaise: 500 }],
    });
    expect(r).toMatchObject({
      ok: true,
      data: { rowCount: 1, unitCount: 100, totalValuePaise: 50_000 },
    });
    expect(await env.db.select().from(items)).toHaveLength(0);
  });

  it('upload with a destination is two recorded steps shown as one expandable entry (Q-22 decision)', async () => {
    const created = ok(
      await stockService.createItem(
        env.deps,
        env.ctx.cm,
        {
          name: 'Motor driver',
          quantity: 6,
          unitCostPaise: 30_000,
          destinationLabId: env.people.labA.id,
        },
        key(),
      ),
    );
    expect(created.shipmentId).toBeTruthy();
    const [alloc] = await allocationsOf(env, created.id);
    expect(alloc).toMatchObject({
      status: 'IN_TRANSIT',
      destinationLabId: env.people.labA.id,
      responsibleUserId: env.people.cm.id,
    });

    const flat = await stockService.historyLines(env.deps, env.ctx.cm, created.id, {});
    expect(flat.data.map((l) => l.eventType).sort()).toEqual(['SHIPMENT_SENT', 'STOCK_CREATED']);
    const grouped = await stockService.historyEntries(env.deps, env.ctx.cm, created.id, {});
    expect(grouped.data).toHaveLength(1);
    expect(grouped.data[0]!.headline.eventType).toBe('SHIPMENT_SENT');
    expect(grouped.data[0]!.lines.map((l) => l.eventType)).toEqual([
      'STOCK_CREATED',
      'SHIPMENT_SENT',
    ]);
    expect(grouped.data[0]!.lines[0]!.actor.name).toBe('Test CM');
  });

  it('corrects descriptive fields with a history line and refuses quantity, status or holder changes (FR-07, Q-07)', async () => {
    const { item } = await createStock(env, 'Sensr', 10, 1_000);
    const fixed = ok(
      await stockService.correct(
        env.deps,
        env.ctx.cm,
        item.id,
        { expectedVersion: 1, name: 'Sensor', unitCostPaise: 1_200, reason: 'Typo' },
        key(),
      ),
    );
    expect(fixed).toMatchObject({
      name: 'Sensor',
      unitCostPaise: 1_200,
      totalQuantity: 10,
      version: 2,
    });
    const history = await stockService.historyLines(env.deps, env.ctx.cm, item.id, {});
    const correction = history.data.find((l) => l.eventType === 'STOCK_CORRECTED')!;
    expect(correction.note).toContain('Name: Sensr → Sensor');
    expect(correction.note).toContain('Unit cost: ₹10.00 → ₹12.00');
    expect(correction.fromStatus).toBe(correction.toStatus);

    failsWith(
      await stockService.correct(
        env.deps,
        env.ctx.cm,
        item.id,
        { expectedVersion: 2, quantity: 50 },
        key(),
      ),
      'VALIDATION_FAILED',
    );
    failsWith(
      await stockService.correct(
        env.deps,
        env.ctx.cm,
        item.id,
        { expectedVersion: 2, status: 'IN_LAB' },
        key(),
      ),
      'VALIDATION_FAILED',
    );
    failsWith(
      await stockService.correct(
        env.deps,
        env.ctx.cm,
        item.id,
        { expectedVersion: 1, name: 'Stale' },
        key(),
      ),
      'ITEM_CHANGED',
    );
    failsWith(
      await stockService.correct(
        env.deps,
        env.ctx.cm,
        item.id,
        { expectedVersion: 2, serialOrTag: 'SN-1' },
        key(),
      ),
      'VALIDATION_FAILED',
    );
  });

  it('searches and filters stock, showing the current holder (FR-07)', async () => {
    await createStock(env, 'Ultrasonic sensor', 5);
    await createStock(env, 'Breadboard', 3);
    const r = await stockService.list(env.deps, env.ctx.cm, { q: 'sonic' });
    expect(r.data).toHaveLength(1);
    expect(r.data[0]).toMatchObject({
      name: 'Ultrasonic sensor',
      status: 'WITH_CENTRAL_MANAGER',
      responsible: { name: 'Test CM', role: 'CENTRAL_MANAGER' },
    });
    expect((await stockService.list(env.deps, env.ctx.cm, { central: true })).page.total).toBe(2);
    expect((await stockService.list(env.deps, env.ctx.cm, { status: 'IN_LAB' })).page.total).toBe(
      0,
    );
    const holders = await stockService.currentHolders(env.deps, env.ctx.cm, r.data[0]!.itemId);
    expect(holders).toEqual([
      expect.objectContaining({ quantity: 5, status: 'WITH_CENTRAL_MANAGER' }),
    ]);
  });

  it('refuses stock commands from other roles (permissions come from the account)', async () => {
    failsWith(
      await stockService.createItem(
        env.deps,
        env.ctx.la,
        { name: 'X', quantity: 1, unitCostPaise: 1 },
        key(),
      ),
      'FORBIDDEN',
    );
    failsWith(
      await stockService.importStock(
        env.deps,
        env.ctx.instructor,
        { rows: [{ name: 'X', quantity: 1, unitCostPaise: 1 }] },
        key(),
      ),
      'FORBIDDEN',
    );
    await expect(stockService.list(env.deps, env.ctx.student, {})).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(await env.db.select().from(items)).toHaveLength(0);
  });
});
