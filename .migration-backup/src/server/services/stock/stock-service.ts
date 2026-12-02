/**
 * Stock management (FR-06, FR-07, FR-20, FR-21).
 * - Create one item or import a file: every row valid, or nothing is saved.
 * - New stock is With Central Manager; with a destination lab it is also shipped in the same transaction
 *   (Q-22 decision 2026-12-02: two permanent history lines, one correlation id, shown as one expandable entry).
 * - Correction changes descriptive fields only (Q-07 design proposal): name, unit cost, serial or tag, extra
 *   columns. It can never change quantity, status, holder or lab, so it can't bypass the state machine.
 *   Every correction writes a permanent history line.
 * Spreadsheet parsing (xlsx/csv → rows) belongs to src/server/import (integration-engineer, Q-23).
 */
import { z } from 'zod';
import type { AuthContext } from '@/contracts/auth/context';
import { ExpectedVersion, Uuid, type ApiList } from '@/contracts/api/common';
import {
  CreateItemRequest,
  StockListQuery,
  type ItemDetail,
  type HistoryLineView,
  type ImportRow,
} from '@/contracts/api/stock';
import type { Item } from '@/contracts/domain/entities';
import { DomainError, type RowError } from '@/domain/errors';
import { groupHistory } from '@/domain/inventory/history-groups';
import { validateStockRows, type ValidStockRow } from '@/domain/stock/import-rows';
import {
  allocationsRepository,
  historyRepository,
  itemsRepository,
  type DbExecutor,
} from '@/server/repositories';
import { listHistory, listStockRows, type HistoryRecord } from '@/server/repositories/read';
import { runCommand } from '@/server/services/shared/command';
import { actorOf, requirePermission, type ServiceDeps } from '@/server/services/shared/context';
import { ServiceError, notFound, toApiError } from '@/server/services/shared/errors';
import { itemEntity, isoRequired, parseInput, toList } from '@/server/services/shared/mappers';
import { newCorrelationId } from '@/server/services/shared/transition';
import { shipFromCentral } from '@/server/services/movement/shipments-service';

/** Pending Q-23: a generous upper bound so a runaway file can't exhaust the server. */
export const MAX_IMPORT_ROWS = 5000;

export const ImportStockCommand = z.object({
  rows: z.array(z.unknown()).min(1).max(MAX_IMPORT_ROWS),
  destinationLabId: Uuid.optional(),
});

export const CorrectItemCommand = z
  .object({
    expectedVersion: ExpectedVersion,
    name: z.string().trim().min(1).max(200).optional(),
    unitCostPaise: z.number().int().min(0).optional(),
    serialOrTag: z.string().trim().min(1).max(100).nullable().optional(),
    extra: z.record(z.string(), z.string()).optional(),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

const rupees = (paise: number) => `₹${(paise / 100).toFixed(2)}`;

export interface ImportPreview {
  rowCount: number;
  unitCount: number;
  totalValuePaise: number;
  rows: ImportRow[];
}

export interface HistoryEntry {
  correlationId: string;
  occurredAt: string;
  headline: HistoryLineView;
  lines: HistoryLineView[];
}

export const lineView = (r: HistoryRecord): HistoryLineView => ({
  id: r.id,
  occurredAt: isoRequired(r.occurredAt),
  eventType: r.eventType,
  actorId: r.actorId,
  itemId: r.itemId,
  allocationId: r.allocationId,
  quantity: r.quantity,
  fromStatus: r.fromStatus,
  toStatus: r.toStatus,
  fromResponsibleId: r.fromResponsibleId,
  toResponsibleId: r.toResponsibleId,
  fromLabId: r.fromLabId,
  toLabId: r.toLabId,
  note: r.note,
  photoId: r.photoId,
  shipmentId: r.shipmentId,
  studentRequestId: r.studentRequestId,
  auditId: r.auditId,
  correlationId: r.correlationId,
  actor: r.actor,
  ...(r.fromResponsible ? { fromResponsible: r.fromResponsible } : {}),
  ...(r.toResponsible ? { toResponsible: r.toResponsible } : {}),
});

/** Validates rows and serial numbers against the database. Throws VALIDATION_FAILED with every row error. */
async function checkRows(db: DbExecutor, rows: readonly unknown[]): Promise<ValidStockRow[]> {
  const result = validateStockRows(rows);
  const errors: RowError[] = result.ok ? [] : [...result.errors];
  const valid = result.ok ? result.rows : [];
  const candidates = result.ok ? valid : (rows as { serialOrTag?: unknown }[]);
  for (const [i, r] of candidates.entries()) {
    const serial = typeof r?.serialOrTag === 'string' ? r.serialOrTag.trim() : '';
    if (serial && (await itemsRepository.findBySerial(db, serial)))
      errors.push({
        row: i + 1,
        column: 'serialOrTag',
        message: `Serial or tag ${serial} is already used by another item.`,
      });
  }
  if (errors.length)
    throw new DomainError(
      'VALIDATION_FAILED',
      errors.length === 1
        ? 'One row needs fixing. Nothing was saved.'
        : `${errors.length} problems need fixing. Nothing was saved.`,
      'Fix the rows listed and upload the file again.',
      { rowErrors: errors.sort((a, b) => a.row - b.row) },
    );
  return valid;
}

/** Creates rows With Central Manager (one STOCK_CREATED line each) and optionally ships them. */
async function createStock(
  tx: DbExecutor,
  ctx: AuthContext,
  rows: ValidStockRow[],
  destinationLabId: string | undefined,
  now: Date,
) {
  const correlationId = newCorrelationId();
  const created: { item: Item; allocationId: string; quantity: number }[] = [];
  for (const row of rows) {
    const { item, allocation } = await itemsRepository.insertWithAllocation(
      tx,
      { ...row, totalQuantity: row.quantity, createdById: ctx.userId },
      {
        status: 'WITH_CENTRAL_MANAGER',
        responsibleUserId: ctx.userId,
        labId: null,
        destinationLabId: null,
        shipmentId: null,
        studentRequestId: null,
        studentId: null,
      },
    );
    await historyRepository.append(tx, [
      {
        occurredAt: now,
        eventType: 'STOCK_CREATED',
        actorId: ctx.userId,
        itemId: item.id,
        allocationId: allocation.id,
        quantity: row.quantity,
        fromStatus: null,
        toStatus: 'WITH_CENTRAL_MANAGER',
        fromResponsibleId: null,
        toResponsibleId: ctx.userId,
        correlationId,
      },
    ]);
    created.push({ item: itemEntity(item), allocationId: allocation.id, quantity: row.quantity });
  }
  let shipmentId: string | undefined;
  if (destinationLabId) {
    const { shipment } = await shipFromCentral(tx, {
      actor: actorOf(ctx),
      toLabId: destinationLabId,
      picks: created.map((c) => ({
        allocationId: c.allocationId,
        expectedVersion: 1,
        quantity: c.quantity,
      })),
      correlationId,
      now,
    });
    shipmentId = shipment.id;
  }
  return { created, shipmentId };
}

/**
 * History visible to the caller: everything for the Central Manager; for lab staff only lines that touch
 * their labs; for a student only lines where they were the responsible person (D-014).
 */
async function visibleHistory(db: DbExecutor, ctx: AuthContext, itemId: string) {
  const lines = await listHistory(db, { itemId });
  const actor = actorOf(ctx);
  if (actor.labIds === 'ALL') return lines;
  if (ctx.role === 'STUDENT')
    return lines.filter(
      (l) => l.fromResponsibleId === ctx.userId || l.toResponsibleId === ctx.userId,
    );
  const labs = actor.labIds;
  return lines.filter(
    (l) => (l.fromLabId && labs.includes(l.fromLabId)) || (l.toLabId && labs.includes(l.toLabId)),
  );
}

export const stockService = {
  /* ---------- reads ---------- */

  async list(deps: ServiceDeps, ctx: AuthContext, query: unknown) {
    requirePermission(ctx, 'stock.readAll');
    const raw = (query ?? {}) as Record<string, unknown>;
    const q = parseInput(StockListQuery, raw);
    const statuses =
      q.status === undefined ? undefined : Array.isArray(q.status) ? q.status : [q.status];
    const { rows, total } = await listStockRows(
      deps.db,
      {
        q: q.q,
        labId: q.labId,
        statuses,
        holderId: q.holderId,
        central: raw.central === true || raw.central === 'true',
      },
      q,
    );
    return toList(rows, total, q);
  },

  /** Item detail: catalogue entry plus every allocation with its status and current holder (FR-07). */
  async get(deps: ServiceDeps, ctx: AuthContext, id: string): Promise<ItemDetail | null> {
    requirePermission(ctx, 'stock.readAll');
    const item = await itemsRepository.findById(deps.db, id);
    if (!item) return null;
    const { rows } = await listStockRows(deps.db, { itemId: id }, { page: 1, pageSize: 1000 });
    return { ...itemEntity(item), allocations: rows };
  },

  /** "Who has it now": each allocation's status and its one responsible person. */
  async currentHolders(deps: ServiceDeps, ctx: AuthContext, id: string) {
    const detail = await stockService.get(deps, ctx, id);
    return detail
      ? detail.allocations.map((a) => ({
          allocationId: a.allocationId,
          quantity: a.quantity,
          status: a.status,
          lab: a.lab,
          responsible: a.responsible,
        }))
      : null;
  },

  /** FR-20 permanent history, one line per change (newest first). */
  async historyLines(
    deps: ServiceDeps,
    ctx: AuthContext,
    itemId: string,
    query: unknown,
  ): Promise<ApiList<HistoryLineView>> {
    requirePermission(ctx, 'item.history.read');
    const q = parseInput(StockListQuery.pick({ page: true, pageSize: true }), query ?? {});
    const lines = await visibleHistory(deps.db, ctx, itemId);
    const start = (q.page - 1) * q.pageSize;
    return toList(lines.slice(start, start + q.pageSize).map(lineView), lines.length, q);
  },

  /** Q-22 decision: the same history grouped per command — one entry that expands into its lines. */
  async historyEntries(
    deps: ServiceDeps,
    ctx: AuthContext,
    itemId: string,
    query: unknown,
  ): Promise<ApiList<HistoryEntry>> {
    requirePermission(ctx, 'item.history.read');
    const q = parseInput(StockListQuery.pick({ page: true, pageSize: true }), query ?? {});
    const groups = groupHistory((await visibleHistory(deps.db, ctx, itemId)).map(lineView));
    const start = (q.page - 1) * q.pageSize;
    return toList(
      groups.slice(start, start + q.pageSize).map((g) => ({
        correlationId: g.correlationId,
        occurredAt: String(g.occurredAt),
        headline: g.headline,
        lines: g.lines,
      })),
      groups.length,
      q,
    );
  },

  /** Dry run of an import (CA-10): validates every row and serial; saves nothing. */
  async previewImport(deps: ServiceDeps, ctx: AuthContext, input: unknown) {
    requirePermission(ctx, 'stock.import');
    try {
      const { rows } = parseInput(ImportStockCommand.pick({ rows: true }), input);
      const valid = await checkRows(deps.db, rows);
      const preview: ImportPreview = {
        rowCount: valid.length,
        unitCount: valid.reduce((n, r) => n + r.quantity, 0),
        totalValuePaise: valid.reduce((n, r) => n + r.quantity * r.unitCostPaise, 0),
        // Contract ImportRow shape: no serial → field absent (not null).
        rows: valid.map(({ serialOrTag, extra, ...r }) => ({
          ...r,
          ...(serialOrTag ? { serialOrTag } : {}),
          ...(Object.keys(extra).length ? { extra } : {}),
        })),
      };
      return { ok: true as const, data: preview };
    } catch (e) {
      return { ok: false as const, error: toApiError(e, ctx.requestId) };
    }
  },

  /* ---------- commands ---------- */

  /** FR-06: import a whole file atomically. Any invalid row → nothing saved, every problem reported. */
  importStock(deps: ServiceDeps, ctx: AuthContext, input: unknown, key: string) {
    return runCommand<{ createdItems: number; itemIds: string[]; shipmentId?: string }>(
      deps,
      ctx,
      {
        name: 'stock.import',
        idempotencyKey: key,
        input,
        guard: () => {
          requirePermission(ctx, 'stock.import');
          if ((input as { destinationLabId?: unknown })?.destinationLabId)
            requirePermission(ctx, 'shipment.create');
        },
      },
      async (tx, now) => {
        const req = parseInput(ImportStockCommand, input);
        const rows = await checkRows(tx, req.rows);
        const { created, shipmentId } = await createStock(tx, ctx, rows, req.destinationLabId, now);
        return {
          createdItems: created.length,
          itemIds: created.map((c) => c.item.id),
          ...(shipmentId ? { shipmentId } : {}),
        };
      },
    );
  },

  /** FR-06 "Add one item": the same rules as one import row. */
  createItem(deps: ServiceDeps, ctx: AuthContext, input: unknown, key: string) {
    return runCommand<Item & { shipmentId?: string }>(
      deps,
      ctx,
      {
        name: 'stock.create',
        idempotencyKey: key,
        input,
        guard: () => {
          requirePermission(ctx, 'stock.create');
          if ((input as { destinationLabId?: unknown })?.destinationLabId)
            requirePermission(ctx, 'shipment.create');
        },
      },
      async (tx, now) => {
        const { destinationLabId, ...row } = parseInput(CreateItemRequest, input);
        // One item: a used serial is a duplicate of a single field (the form marks it).
        if (row.serialOrTag && (await itemsRepository.findBySerial(tx, row.serialOrTag)))
          throw new ServiceError(
            'DUPLICATE',
            `Serial or tag number ${row.serialOrTag} is already used.`,
            {
              fieldErrors: [
                { path: 'serialOrTag', message: 'This serial or tag number is already used.' },
              ],
            },
          );
        const rows = await checkRows(tx, [row]);
        const { created, shipmentId } = await createStock(tx, ctx, rows, destinationLabId, now);
        return { ...created[0]!.item, ...(shipmentId ? { shipmentId } : {}) };
      },
    );
  },

  /** FR-07 correction (descriptive fields only), with one permanent history line describing the change. */
  correct(deps: ServiceDeps, ctx: AuthContext, id: string, input: unknown, key: string) {
    return runCommand<Item>(
      deps,
      ctx,
      {
        name: 'stock.correct',
        idempotencyKey: key,
        input: { id, input },
        guard: () => requirePermission(ctx, 'stock.correct'),
      },
      async (tx, now) => {
        const raw = (input ?? {}) as Record<string, unknown>;
        for (const field of ['quantity', 'totalQuantity', 'status', 'responsibleUserId', 'labId'])
          if (field in raw)
            throw new ServiceError(
              'VALIDATION_FAILED',
              "A correction can't change quantity, status, holder or lab.",
              {
                action: 'Those change only through shipments, receipts and transfers.',
              },
            );
        const req = parseInput(CorrectItemCommand, input);
        const item = await itemsRepository.findById(tx, id);
        if (!item) throw notFound('this item');
        const changes: string[] = [];
        const patch: Parameters<typeof itemsRepository.updateDetails>[3] = {};
        if (req.name !== undefined && req.name !== item.name) {
          changes.push(`Name: ${item.name} → ${req.name}`);
          patch.name = req.name;
        }
        if (req.unitCostPaise !== undefined && req.unitCostPaise !== item.unitCostPaise) {
          changes.push(`Unit cost: ${rupees(item.unitCostPaise)} → ${rupees(req.unitCostPaise)}`);
          patch.unitCostPaise = req.unitCostPaise;
        }
        if (req.serialOrTag !== undefined && (req.serialOrTag ?? null) !== item.serialOrTag) {
          if (req.serialOrTag && item.totalQuantity !== 1)
            throw new ServiceError(
              'VALIDATION_FAILED',
              'Only an item with quantity 1 can have a serial or tag number.',
            );
          if (req.serialOrTag) {
            const other = await itemsRepository.findBySerial(tx, req.serialOrTag);
            if (other && other.id !== id)
              throw new ServiceError(
                'DUPLICATE',
                `Serial or tag number ${req.serialOrTag} is already used.`,
                { fieldErrors: [{ path: 'serialOrTag', message: 'Already used.' }] },
              );
          }
          changes.push(
            `Serial or tag: ${item.serialOrTag ?? 'none'} → ${req.serialOrTag ?? 'none'}`,
          );
          patch.serialOrTag = req.serialOrTag ?? null;
        }
        if (
          req.extra !== undefined &&
          JSON.stringify(req.extra) !== JSON.stringify(item.extra ?? {})
        ) {
          changes.push('Other columns updated');
          patch.extra = req.extra;
        }
        if (!changes.length)
          throw new ServiceError('VALIDATION_FAILED', 'Nothing was changed.', {
            action: 'Change a detail, then save.',
          });
        const updated = await itemsRepository.updateDetails(tx, id, req.expectedVersion, patch);
        // History needs an allocation: the line is attached to the item's largest allocation, status unchanged.
        const allocations = await allocationsRepository.listByItem(tx, id);
        const anchor = [...allocations].sort((a, b) => b.quantity - a.quantity)[0]!;
        await historyRepository.append(tx, [
          {
            occurredAt: now,
            eventType: 'STOCK_CORRECTED',
            actorId: ctx.userId,
            itemId: id,
            allocationId: anchor.id,
            quantity: item.totalQuantity,
            fromStatus: anchor.status,
            toStatus: anchor.status,
            note: [changes.join('; '), req.reason ? `Reason: ${req.reason}` : '']
              .filter(Boolean)
              .join('. '),
            correlationId: newCorrelationId(),
          },
        ]);
        return itemEntity(updated);
      },
    );
  },
};
