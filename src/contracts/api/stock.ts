/** Stock and item endpoints — API_CONTRACTS.md §9.4. */
import { z } from 'zod';
import { INVENTORY_STATUSES, type InventoryStatus, type Role } from '@/contracts/domain/enums';
import type { HistoryLine, Item, UUID } from '@/contracts/domain/entities';
import { ListQuery, Uuid } from '@/contracts/api/common';

export const StockListQuery = ListQuery.extend({
  labId: Uuid.optional(),
  status: z.union([z.enum(INVENTORY_STATUSES), z.array(z.enum(INVENTORY_STATUSES))]).optional(),
  holderId: Uuid.optional(),
});
export type StockListQuery = z.infer<typeof StockListQuery>;

/**
 * One stock row — shared by the spreadsheet import and the "Add one item" form (FR-06).
 * Numeric limits pending Q-25; serial/tag rules pending Q-24.
 */
export const ImportRow = z.object({
  name: z.string().trim().min(1).max(200),
  quantity: z.number().int().min(1),
  unitCostPaise: z.number().int().min(0),
  serialOrTag: z.string().trim().min(1).max(100).optional(),
  isConsumable: z.boolean().optional(),
  extra: z.record(z.string(), z.string()).optional(),
});
export type ImportRow = z.infer<typeof ImportRow>;

/** destinationLabId behaviour pending Q-22 / Q-27. */
export const CreateItemRequest = ImportRow.extend({ destinationLabId: Uuid.optional() });
export type CreateItemRequest = z.infer<typeof CreateItemRequest>;

export interface ImportResult {
  createdItems: number;
  shipmentId?: UUID;
}

/** FR-07: name, quantity, lab, status and holder. */
export interface StockRow {
  allocationId: UUID;
  itemId: UUID;
  name: string;
  serialOrTag: string | null;
  quantity: number;
  status: InventoryStatus;
  lab: { id: UUID; name: string } | null;
  responsible: { id: UUID; name: string; role: Role };
  version: number;
}

export interface ItemDetail extends Item {
  allocations: StockRow[];
}

export interface HistoryLineView extends HistoryLine {
  actor: { id: UUID; name: string };
  fromResponsible?: { id: UUID; name: string };
  toResponsible?: { id: UUID; name: string };
  photoUrl?: string;
}
