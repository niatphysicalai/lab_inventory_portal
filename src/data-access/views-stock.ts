/**
 * Stock page view models (CM refinement, Agent 2). Grouped product view of the Stock page.
 *
 * GROUPING RULE (there is no product id in the schema):
 * - A quantity-tracked item (no serial or tag) is its own product: grouped by item id. Two items are never merged
 *   because their names look alike.
 * - Serialized units (one item per physical unit) are grouped when their name is EXACTLY equal after trimming,
 *   collapsing inner whitespace and ignoring letter case, AND their unit cost is equal. Anything else stays apart.
 *
 * AVAILABLE quantity = units With Central Manager in the Central Store plus units In lab. Units that are reserved
 * (for a student or a transfer), handed over, with a student, returned, in transit or flagged are not available.
 */
import { z } from 'zod';
import { INVENTORY_STATUSES, ListQuery, Uuid } from '@/contracts';
import type { InventoryStatus, Role, UUID } from '@/contracts';

/** The location filter: the Central Store or one lab id. */
export const CENTRAL_STORE = 'central' as const;

export const StockGroupsQuery = ListQuery.pick({ page: true, pageSize: true, q: true }).extend({
  location: z.union([z.literal(CENTRAL_STORE), Uuid]).optional(),
  status: z.enum(INVENTORY_STATUSES).optional(),
});
export type StockGroupsQuery = z.infer<typeof StockGroupsQuery>;
/** What callers pass (page and page size optional). */
export type StockGroupsQueryInput = z.input<typeof StockGroupsQuery>;

/** Statuses counted as available (see the module comment). */
export const AVAILABLE_STATUSES: readonly InventoryStatus[] = ['WITH_CENTRAL_MANAGER', 'IN_LAB'];

export type StockPlaceView = { kind: 'CENTRAL' } | { kind: 'LAB'; id: UUID; name: string };

/** One allocation of a product: one quantity, one status, one responsible person. */
export interface StockAllocationView {
  allocationId: UUID;
  itemId: UUID;
  serialOrTag: string | null;
  quantity: number;
  status: InventoryStatus;
  /** Where the units are shown: In transit → where they are going; otherwise where they are. */
  place: StockPlaceView;
  /** Where they come from (In transit) or are reserved to go (Reserved for transfer); else null. */
  from: StockPlaceView | null;
  to: StockPlaceView | null;
  responsible: { id: UUID; name: string; role: Role };
  version: number;
}

export interface StockGroupView {
  /** 'item:<id>' or 'serial:<normalized name>|<unit cost paise>'. */
  key: string;
  name: string;
  unitCostPaise: number;
  serialized: boolean;
  imageUrl?: string | null;
  /** Quantity-tracked products link to their one item; serialized units link per allocation. */
  itemId: UUID | null;
  totalQuantity: number;
  availableQuantity: number;
  /** Distinct places across all allocations (Central Store and labs). */
  locationCount: number;
  /** Allocations matching the search and filters (all of them when nothing is filtered). */
  matchingQuantity: number;
  allocationCount: number;
  /** True when the search matched a serial or tag in this product, so the page opens it. */
  matchedBySerial: boolean;
  allocations: StockAllocationView[];
}

export interface StockGroupsView {
  data: StockGroupView[];
  page: { page: number; pageSize: number; total: number; totalPages: number };
  filtered: boolean;
}
