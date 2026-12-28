/**
 * Lab Manager stock view models (D-030). Client-safe types and query contract only.
 *
 * Same grouping rule as the Central Manager Stock page (src/data-access/views-stock.ts) but every number covers
 * ONE lab: the Lab Manager's own. "Available" = units In lab (there is no Central Store here).
 */
import { z } from 'zod';
import { INVENTORY_STATUSES, ListQuery } from '@/contracts';
import type { InventoryStatus, Role, UUID } from '@/contracts';

/** Statuses that can occur at a campus (With Central Manager lives only in the Central Store). */
export const LAB_STOCK_STATUSES: readonly InventoryStatus[] = INVENTORY_STATUSES.filter(
  (s) => s !== 'WITH_CENTRAL_MANAGER',
);

/** There is deliberately no lab or location field: the lab comes from the signed-in account only. */
export const LabStockQuery = ListQuery.pick({ page: true, pageSize: true, q: true }).extend({
  status: z
    .enum(INVENTORY_STATUSES)
    .refine((s) => s !== 'WITH_CENTRAL_MANAGER', 'Not a status that occurs in a lab.')
    .optional(),
});
export type LabStockQuery = z.infer<typeof LabStockQuery>;

export const LAB_AVAILABLE_STATUSES: readonly InventoryStatus[] = ['IN_LAB'];

export interface LabStockAllocationView {
  allocationId: UUID;
  itemId: UUID;
  serialOrTag: string | null;
  quantity: number;
  status: InventoryStatus;
  /** Set when the units are moving: coming from or going to another place (a lab name or "Central Store"). */
  movement: { direction: 'FROM' | 'TO'; place: string } | null;
  responsible: { id: UUID; name: string; role: Role };
  /** The student holding, returning or handed the units. */
  student: { id: UUID; name: string } | null;
}

export interface LabStockGroupView {
  key: string;
  name: string;
  unitCostPaise: number;
  serialized: boolean;
  imageUrl?: string | null;
  /** Quantity-tracked products link to their one item; serialized units link per allocation. */
  itemId: UUID | null;
  totalQuantity: number;
  availableQuantity: number;
  matchingQuantity: number;
  allocationCount: number;
  matchedBySerial: boolean;
  allocations: LabStockAllocationView[];
}

export interface LabStockView {
  data: LabStockGroupView[];
  page: { page: number; pageSize: number; total: number; totalPages: number };
  filtered: boolean;
}

export interface LabItemView {
  item: {
    id: UUID;
    name: string;
    serialOrTag: string | null;
    imageUrl?: string | null;
    unitCostPaise: number;
    createdAt: string;
    extra: Record<string, string>;
  };
  /** Allocations at this lab only (other labs' units are never listed). */
  allocations: LabStockAllocationView[];
  totalQuantityAtLab: number;
}
