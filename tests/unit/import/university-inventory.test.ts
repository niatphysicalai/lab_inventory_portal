/**
 * Real-data importer (D-031) — verified with SYNTHETIC registers only. No company data is used or stored here.
 */
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { allocations, historyLines, items, labs, shipments, users } from '@/server/db/schema';
import type { XlsxCell, XlsxSheet } from '@/server/import/workbook/xlsx-reader';
import {
  buildPlan,
  indexCandidates,
  mapHeader,
  parseRegister,
  productKey,
} from '@/server/import/workbook/university-inventory';
import { applyPlan, preflight } from '@/server/import/workbook/apply';
import { labsService, shipmentsService } from '@/server/services';
import type { ServiceDeps } from '@/server/services';
import { createTestDb } from '../../fixtures/test-db';
import { contextFor } from '../services/helpers';

/** Builds a sheet from rows of [col, value] (row 1 = headers). */
function sheet(name: string, rows: (string | null)[][]): XlsxSheet {
  const cells: XlsxCell[] = [];
  rows.forEach((r, i) =>
    r.forEach((v, j) => {
      if (v === null) return;
      cells.push({
        col: String.fromCharCode(65 + j),
        row: i + 1,
        value: v,
        kind: v === 'TRUE' || v === 'FALSE' ? 'boolean' : /^\d/.test(v) ? 'number' : 'string',
      });
    }),
  );
  return { name, visible: true, cells };
}

const SAMPLE: XlsxSheet[] = [
  sheet('INDEX', [
    ['University Master List'],
    [null],
    ['S.No', 'University'],
    ['1.0', 'Lab 1 (Alpha Institute of Technology)', 'DONE'],
    ['2.0', 'Lab 2 (Beta College)', 'DISPATCHED'],
  ]),
  sheet('ALPHA', [
    ['Sr. No', 'Component', 'Qty', 'Ack of receivement (campus POC)', 'Remarks'],
    ['1.0', 'Servo Motor SG90', '10.0', 'TRUE', null],
    ['2.0', 'Arduino Uno R3', '5.0', 'FALSE', '3 pieces are only sent'],
    ['3.0', 'Arduino Uno R4', '5.0', 'TRUE', null],
    ['4.0', 'Big Robot Kit', null, 'TRUE', null],
    ['5.0', 'Jumper wires', '3O', 'TRUE', null],
  ]),
  sheet('BETA', [
    [
      'Component',
      'Category',
      'Product Link',
      'Qty',
      'ACKNOWLEDGEMENT FROM \nUNIVERSITY POC.',
      'REMARKS',
    ],
    ['servo motor  sg90', 'Actuators', 'https://shop.invalid/sg90', '4.0', 'TRUE', null],
    ['Hot Glue Gun', 'Prototyping tools', 'https://shop.invalid/glue', '2.0', 'TRUE', null],
    [
      'Gluegun',
      'Prototyping tools',
      'https://shop.invalid/glue',
      '2.0',
      'TRUE',
      'Recieve 4 hot melt glue gun',
    ],
  ]),
];

describe('register parsing and planning', () => {
  it('maps headers by text, keeps acknowledgements separate and never guesses quantities', () => {
    expect(mapHeader('ACKNOWLEDGEMENT FROM \nPROCUREMENT TEAM')).toBe('ack_procurement');
    expect(mapHeader('Ack of receivement (campus POC)')).toBe('ack_campus');
    expect(mapHeader('Oty packed on 17th Feb 2026')).toBe('qty_packed_feb17');
    const parsed = parseRegister(SAMPLE);
    expect(parsed.indexEntries.map((e) => e.labNumber)).toEqual(['1', '2']);
    const types = parsed.issues.map((i) => `${i.sheet}:${i.at}:${i.type}`);
    expect(types).toContain('ALPHA:5:NO_QUANTITY');
    expect(types).toContain('ALPHA:6:QTY_NOT_A_WHOLE_NUMBER');
    expect(types).toContain('ALPHA:3:CAMPUS_NOT_ACKNOWLEDGED');
    expect(types).toContain('ALPHA:3:REMARK');
  });

  it('normalises only formatting: R3 and R4 stay distinct, spacing/case differences merge', () => {
    expect(productKey('servo motor  sg90')).toBe(productKey('Servo Motor SG90'));
    expect(productKey('Arduino Uno R3')).not.toBe(productKey('Arduino Uno R4'));
    const plan = buildPlan(parseRegister(SAMPLE));
    expect(plan.products.map((p) => p.key).sort()).toEqual(
      ['arduino uno r3', 'arduino uno r4', 'gluegun', 'hot glue gun', 'servo motor sg90'].sort(),
    );
    expect(plan.products.find((p) => p.key === 'servo motor sg90')!.totalQuantity).toBe(14);
    expect(plan.totals).toMatchObject({ importedLines: 6, skippedLines: 2, units: 28 });
    expect(plan.products.every((p) => !p.costKnown && p.unitCostPaise === 0)).toBe(true);
  });

  it('applies only explicit decisions: equivalents, costs, line corrections, campus identity', () => {
    const plan = buildPlan(parseRegister(SAMPLE), {
      equivalentProducts: [['hot glue gun', 'gluegun']],
      unitCostRupees: { 'arduino uno r4': 1950 },
      lines: { 'ALPHA!6': { qty: 30, note: 'confirmed 30' }, 'ALPHA!2': { skip: true } },
      campuses: {
        ALPHA: {
          labName: 'Alpha Lab',
          collegeName: 'Alpha Institute of Technology',
          confirmed: true,
        },
      },
    });
    expect(plan.products.find((p) => p.key === 'hot glue gun')!.totalQuantity).toBe(4);
    expect(plan.products.find((p) => p.key === 'gluegun')).toBeUndefined();
    expect(plan.products.find((p) => p.key === 'arduino uno r4')!.unitCostPaise).toBe(195000);
    expect(plan.lines.find((l) => l.sheet === 'ALPHA' && l.row === 6)!.quantity).toBe(30);
    expect(plan.lines.find((l) => l.sheet === 'ALPHA' && l.row === 2)).toBeUndefined();
    expect(plan.labs.find((l) => l.sheet === 'ALPHA')).toMatchObject({
      name: 'Alpha Lab',
      confirmed: true,
    });
    expect(plan.issues.some((i) => i.type === 'CAMPUS_UNCONFIRMED' && i.sheet === 'BETA')).toBe(
      true,
    );
  });

  it('suggests INDEX entries without applying them', () => {
    const parsed = parseRegister(SAMPLE);
    expect(indexCandidates('ALPHA', parsed.indexEntries)[0]).toContain(
      'Alpha Institute of Technology',
    );
  });
});

describe('applying the plan to a fresh database', { timeout: 120_000 }, () => {
  async function freshDb() {
    const { db, close } = await createTestDb();
    const [cm, lm] = await db
      .insert(users)
      .values([
        { role: 'CENTRAL_MANAGER', name: 'Synthetic CM', email: 'cm@import-test.invalid' },
        { role: 'LAB_ASSOCIATE', name: 'Synthetic LM', email: 'lm@import-test.invalid' },
      ])
      .returning();
    const deps: ServiceDeps = { db, clock: () => new Date(), log: () => {} };
    return { db, close, cm: cm!, lm: lm!, deps };
  }

  it('imports In transit with the Central Manager responsible, conserves quantities, writes one history line per change', async () => {
    const env = await freshDb();
    try {
      const plan = buildPlan(parseRegister(SAMPLE));
      const r = await applyPlan(env.db, plan, {
        batch: 'synthetic-1',
        sourceLabel: 'a synthetic register',
      });
      expect(r).toMatchObject({
        labsCreated: 2,
        itemsCreated: 5,
        shipmentsCreated: 2,
        linesMoved: 6,
        units: 28,
      });
      const allocs = await env.db.select().from(allocations);
      expect(
        allocs.every((a) => a.status === 'IN_TRANSIT' && a.responsibleUserId === env.cm.id),
      ).toBe(true);
      expect(allocs.reduce((s, a) => s + a.quantity, 0)).toBe(28);
      const [bad] = await env.db
        .execute<{ n: number }>(
          sql`select count(*)::int as n from items i where total_quantity <> (select sum(quantity) from allocations a where a.item_id = i.id)`,
        )
        .then((x) => x.rows);
      expect(bad!.n).toBe(0);
      const hist = await env.db.select().from(historyLines);
      expect(hist.filter((h) => h.eventType === 'STOCK_CREATED')).toHaveLength(5);
      expect(hist.filter((h) => h.eventType === 'SHIPMENT_SENT')).toHaveLength(6);
      expect(hist.find((h) => h.note?.includes('3 pieces are only sent'))).toBeTruthy();
      const labRows = await env.db.select().from(labs);
      expect(labRows.every((l) => l.collegeKey === null)).toBe(true);
      const itemRows = await env.db.select().from(items);
      expect(
        itemRows.every((i) => (i.extra as Record<string, string>).costUnknown === 'true'),
      ).toBe(true);
    } finally {
      await env.close();
    }
  });

  it('after a Lab Manager is assigned, the normal receipt accepts and flags imported lines', async () => {
    const env = await freshDb();
    try {
      await applyPlan(env.db, buildPlan(parseRegister(SAMPLE)), {
        batch: 'synthetic-2',
        sourceLabel: 'synthetic',
      });
      const [alpha] = await env.db.select().from(labs).where(eq(labs.name, 'ALPHA'));
      const cmCtx = contextFor({ ...env.cm, role: 'CENTRAL_MANAGER' }, { kind: 'ALL' });
      const assigned = await labsService.assignStaff(
        env.deps,
        cmCtx,
        alpha!.id,
        { expectedVersion: alpha!.version, labAssociateId: env.lm.id, instructorId: null },
        randomUUID(),
      );
      expect(assigned.ok).toBe(true);
      const lmCtx = contextFor(
        { ...env.lm, role: 'LAB_ASSOCIATE' },
        { kind: 'LABS', labIds: [alpha!.id] },
      );
      const [ship] = await env.db.select().from(shipments).where(eq(shipments.toLabId, alpha!.id));
      const view = await shipmentsService.get(env.deps, lmCtx, ship!.id);
      const lines = view!.lines.map((l) => ({
        shipmentLineId: l.id,
        quantityAccepted: l.itemName === 'Arduino Uno R3' ? 3 : l.quantitySent,
        quantityFlagged: l.itemName === 'Arduino Uno R3' ? 2 : 0,
        ...(l.itemName === 'Arduino Uno R3'
          ? { flagReason: 'MISSING' as const, flagNote: 'Register remark: only 3 sent' }
          : {}),
      }));
      const rec = await shipmentsService.receive(
        env.deps,
        lmCtx,
        ship!.id,
        { expectedVersion: ship!.version, lines },
        randomUUID(),
      );
      expect(rec.ok).toBe(true);
      const after = await env.db.select().from(allocations).where(eq(allocations.labId, alpha!.id));
      expect(after.filter((a) => a.status === 'IN_LAB').reduce((s, a) => s + a.quantity, 0)).toBe(
        18,
      );
      expect(
        after.filter((a) => a.status === 'IN_LAB').every((a) => a.responsibleUserId === env.lm.id),
      ).toBe(true);
      const flagged = await env.db
        .select()
        .from(allocations)
        .where(eq(allocations.status, 'FLAGGED'));
      expect(flagged.reduce((s, a) => s + a.quantity, 0)).toBe(2);
      expect(flagged.every((a) => a.responsibleUserId === env.cm.id)).toBe(true);
    } finally {
      await env.close();
    }
  });

  it('refuses a second import of the same batch and a database with demonstration accounts', async () => {
    const env = await freshDb();
    try {
      const plan = buildPlan(parseRegister(SAMPLE));
      await applyPlan(env.db, plan, { batch: 'synthetic-3', sourceLabel: 'synthetic' });
      await expect(
        applyPlan(env.db, plan, { batch: 'synthetic-3', sourceLabel: 'synthetic' }),
      ).rejects.toThrow(/already been imported/);
      await env.db
        .insert(users)
        .values({ role: 'INSTRUCTOR', name: 'Demo', email: 'demo@example.org' });
      const { problems } = await preflight(env.db, plan, 'other');
      expect(problems.some((p) => p.includes('demonstration accounts'))).toBe(true);
    } finally {
      await env.close();
    }
  });
});
