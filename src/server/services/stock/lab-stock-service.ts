/**
 * Lab-scoped stock reads for the Lab Manager (D-030). Read-only.
 *
 * The lab is ALWAYS taken from the authenticated context (labIdOf); no query field can choose another lab.
 * Everything here covers allocations at that lab, or moving to it, and history lines that involve it. An item
 * with nothing at the lab answers "not found", the same as an item that does not exist (D-014).
 * The Central Manager keeps using stockGroupsService / stockService (behaviour unchanged).
 */
import type { AuthContext } from '@/contracts/auth/context';
import type { ApiList } from '@/contracts/api/common';
import type { HistoryLineView } from '@/contracts/api/stock';
import { INVENTORY_STATUSES } from '@/contracts/domain/enums';
import {
  LAB_AVAILABLE_STATUSES,
  LabStockQuery,
  type LabItemView,
  type LabStockAllocationView,
  type LabStockGroupView,
  type LabStockView,
} from '@/data-access/lm/stock-views';
import { itemsRepository } from '@/server/repositories';
import {
  listHistory,
  listItemAllocationsAtLab,
  listStockGroupAllocations,
  type StockGroupAllocationRecord,
} from '@/server/repositories/read/stock-and-history';
import { labs } from '@/server/db/schema';
import { inArray } from 'drizzle-orm';
import { labIdOf } from '@/server/services/lm/lm-scope';
import { requirePermission, type ServiceDeps } from '@/server/services/shared/context';
import { notFound } from '@/server/services/shared/errors';
import { isoRequired, parseInput, toList } from '@/server/services/shared/mappers';
import { lineView } from '@/server/services/stock/stock-service';
import { ListQuery } from '@/contracts/api/common';

const CENTRAL_STORE = 'Central Store';

/** How an allocation relates to this lab: sitting there, or moving to or from another place. */
export function labAllocationView(
  r: StockGroupAllocationRecord,
  labId: string,
): LabStockAllocationView {
  const coming = r.destinationLab?.id === labId && r.lab?.id !== labId;
  let movement: LabStockAllocationView['movement'] = null;
  if (coming) movement = { direction: 'FROM', place: r.lab?.name ?? CENTRAL_STORE };
  else if (r.status === 'IN_TRANSIT' || r.status === 'RESERVED_FOR_TRANSFER')
    movement = { direction: 'TO', place: r.destinationLab?.name ?? CENTRAL_STORE };
  return {
    allocationId: r.allocationId,
    itemId: r.itemId,
    serialOrTag: r.serialOrTag,
    quantity: r.quantity,
    status: r.status,
    movement,
    responsible: r.responsible,
    student: r.student,
  };
}

const statusOrder = (s: LabStockAllocationView['status']) => INVENTORY_STATUSES.indexOf(s);
const compareAllocations = (a: LabStockAllocationView, b: LabStockAllocationView) =>
  statusOrder(a.status) - statusOrder(b.status) ||
  a.responsible.name.localeCompare(b.responsible.name) ||
  (a.serialOrTag ?? '').localeCompare(b.serialOrTag ?? '') ||
  a.allocationId.localeCompare(b.allocationId);

/** Product rows for one lab (exported for unit tests). Totals cover every allocation at the lab. */
export function buildLabStockGroups(
  keys: readonly string[],
  rows: readonly StockGroupAllocationRecord[],
  labId: string,
): LabStockGroupView[] {
  const byKey = new Map<string, StockGroupAllocationRecord[]>();
  for (const r of rows) byKey.set(r.key, [...(byKey.get(r.key) ?? []), r]);
  return keys.flatMap((key) => {
    const all = byKey.get(key);
    if (!all?.length) return [];
    const first = all[0]!;
    const matching = all.filter((r) => r.matches);
    const serialized = key.startsWith('serial:');
    return [
      {
        key,
        name: first.name,
        unitCostPaise: first.unitCostPaise,
        serialized,
        imageUrl: first.imageUrl ?? null,
        itemId: serialized ? null : first.itemId,
        totalQuantity: all.reduce((n, r) => n + r.quantity, 0),
        availableQuantity: all
          .filter((r) => LAB_AVAILABLE_STATUSES.includes(r.status))
          .reduce((n, r) => n + r.quantity, 0),
        matchingQuantity: matching.reduce((n, r) => n + r.quantity, 0),
        allocationCount: all.length,
        matchedBySerial: matching.some((r) => r.serialHit),
        allocations: matching.map((r) => labAllocationView(r, labId)).sort(compareAllocations),
      },
    ];
  });
}

export const labStockService = {
  /** Stock at the Lab Manager's lab, grouped by product. */
  async list(deps: ServiceDeps, ctx: AuthContext, query: unknown): Promise<LabStockView> {
    requirePermission(ctx, 'stock.read');
    const labId = labIdOf(ctx);
    const q = parseInput(LabStockQuery, query ?? {});
    const { rows, keys, total } = await listStockGroupAllocations(
      deps.db,
      { scopeLabId: labId, q: q.q, status: q.status },
      q,
    );
    return {
      data: buildLabStockGroups(keys, rows, labId),
      page: {
        page: q.page,
        pageSize: q.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / q.pageSize)),
      },
      filtered: Boolean(q.q || q.status),
    };
  },

  /** One item as seen from this lab: its allocations here. Null (not found) when there are none. */
  async item(deps: ServiceDeps, ctx: AuthContext, itemId: string): Promise<LabItemView | null> {
    requirePermission(ctx, 'stock.read');
    const labId = labIdOf(ctx);
    if (!/^[0-9a-f-]{36}$/i.test(itemId)) return null;
    const rows = await listItemAllocationsAtLab(deps.db, itemId, labId);
    if (!rows.length) return null;
    const item = await itemsRepository.findById(deps.db, itemId);
    if (!item) return null;
    const allocations = rows.map((r) => labAllocationView(r, labId)).sort(compareAllocations);
    return {
      item: {
        id: item.id,
        name: item.name,
        serialOrTag: item.serialOrTag,
        imageUrl: item.imageUrl ?? null,
        unitCostPaise: item.unitCostPaise,
        createdAt: isoRequired(item.createdAt),
        extra: (item.extra ?? {}) as Record<string, string>,
      },
      allocations,
      totalQuantityAtLab: allocations.reduce((n, a) => n + a.quantity, 0),
    };
  },

  /** History lines of the item that involve this lab (newest first), plus the names of labs they mention. */
  async itemHistory(
    deps: ServiceDeps,
    ctx: AuthContext,
    itemId: string,
    query: unknown,
  ): Promise<ApiList<HistoryLineView> & { labNames: Record<string, string> }> {
    requirePermission(ctx, 'item.history.read');
    const labId = labIdOf(ctx);
    // Same rule as the item page: nothing at this lab means the item is not found here.
    if (!(await labStockService.item(deps, ctx, itemId))) throw notFound('this item');
    const q = parseInput(ListQuery.pick({ page: true, pageSize: true }), query ?? {});
    const lines = (await listHistory(deps.db, { itemId })).filter(
      (l) => l.fromLabId === labId || l.toLabId === labId,
    );
    const start = (q.page - 1) * q.pageSize;
    const pageLines = lines.slice(start, start + q.pageSize).map(lineView);
    const ids = [
      ...new Set(
        pageLines.flatMap((l) => [l.fromLabId, l.toLabId]).filter((x): x is string => !!x),
      ),
    ];
    const named = ids.length
      ? await deps.db
          .select({ id: labs.id, name: labs.name })
          .from(labs)
          .where(inArray(labs.id, ids))
      : [];
    return {
      ...toList(pageLines, lines.length, q),
      labNames: Object.fromEntries(named.map((l) => [l.id, l.name])),
    };
  },
};
