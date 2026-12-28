/**
 * Stock page, grouped by product (CM refinement, FR-07). Read-only.
 *
 * One row per product with its allocation breakdown. Grouping rule and the meaning of "available" are defined in
 * src/data-access/views-stock.ts (and the SQL product key in src/server/repositories/read/stock-and-history.ts):
 * quantity-tracked items group by item id; serialized units group by exact normalized name + unit cost.
 * Search and filters select allocations; a product is listed when at least one allocation matches, and its
 * totals always cover every allocation, so the page can say "matching X of Y".
 */
import type { AuthContext } from '@/contracts/auth/context';
import { INVENTORY_STATUSES } from '@/contracts/domain/enums';
import {
  AVAILABLE_STATUSES,
  StockGroupsQuery,
  type StockAllocationView,
  type StockGroupView,
  type StockGroupsView,
  type StockPlaceView,
} from '@/data-access/views-stock';
import {
  listStockGroupAllocations,
  type StockGroupAllocationRecord,
} from '@/server/repositories/read/stock-and-history';
import { requirePermission, type ServiceDeps } from '@/server/services/shared/context';
import { parseInput } from '@/server/services/shared/mappers';

const CENTRAL: StockPlaceView = { kind: 'CENTRAL' };
const placeOf = (lab: { id: string; name: string } | null): StockPlaceView =>
  lab ? { kind: 'LAB', id: lab.id, name: lab.name } : CENTRAL;
const placeKey = (p: StockPlaceView) => (p.kind === 'CENTRAL' ? 'central' : p.id);

export function allocationView(r: StockGroupAllocationRecord): StockAllocationView {
  const moving = r.status === 'IN_TRANSIT';
  return {
    allocationId: r.allocationId,
    itemId: r.itemId,
    serialOrTag: r.serialOrTag,
    quantity: r.quantity,
    status: r.status,
    // In transit is shown where it is going (a hand-back goes to the Central Store).
    place: moving ? placeOf(r.destinationLab) : placeOf(r.lab),
    from: moving ? placeOf(r.lab) : null,
    to: moving
      ? placeOf(r.destinationLab)
      : r.status === 'RESERVED_FOR_TRANSFER'
        ? placeOf(r.destinationLab)
        : null,
    responsible: r.responsible,
    version: r.version,
  };
}

const statusOrder = (s: StockAllocationView['status']) => INVENTORY_STATUSES.indexOf(s);
function compareAllocations(a: StockAllocationView, b: StockAllocationView) {
  const pa = a.place.kind === 'CENTRAL' ? '' : a.place.name;
  const pb = b.place.kind === 'CENTRAL' ? '' : b.place.name;
  return (
    pa.localeCompare(pb) ||
    statusOrder(a.status) - statusOrder(b.status) ||
    a.responsible.name.localeCompare(b.responsible.name) ||
    (a.serialOrTag ?? '').localeCompare(b.serialOrTag ?? '') ||
    a.allocationId.localeCompare(b.allocationId)
  );
}

/** Builds product rows from every allocation of the products on the page (exported for unit tests). */
export function buildStockGroups(
  keys: readonly string[],
  rows: readonly StockGroupAllocationRecord[],
): StockGroupView[] {
  const byKey = new Map<string, StockGroupAllocationRecord[]>();
  for (const r of rows) byKey.set(r.key, [...(byKey.get(r.key) ?? []), r]);
  return keys.flatMap((key) => {
    const all = byKey.get(key);
    if (!all?.length) return [];
    const first = all[0]!;
    const views = all.map((r) => ({ r, v: allocationView(r) }));
    const matching = views.filter((x) => x.r.matches);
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
          .filter((r) => AVAILABLE_STATUSES.includes(r.status))
          .reduce((n, r) => n + r.quantity, 0),
        locationCount: new Set(views.map((x) => placeKey(x.v.place))).size,
        matchingQuantity: matching.reduce((n, x) => n + x.r.quantity, 0),
        allocationCount: all.length,
        matchedBySerial: matching.some((x) => x.r.serialHit),
        allocations: matching.map((x) => x.v).sort(compareAllocations),
      },
    ];
  });
}

export const stockGroupsService = {
  async list(deps: ServiceDeps, ctx: AuthContext, query: unknown): Promise<StockGroupsView> {
    requirePermission(ctx, 'stock.readAll');
    const q = parseInput(StockGroupsQuery, query ?? {});
    const { rows, keys, total } = await listStockGroupAllocations(
      deps.db,
      { q: q.q, location: q.location, status: q.status },
      q,
    );
    return {
      data: buildStockGroups(keys, rows),
      page: {
        page: q.page,
        pageSize: q.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / q.pageSize)),
      },
      filtered: Boolean(q.q || q.location || q.status),
    };
  },
};
