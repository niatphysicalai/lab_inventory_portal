/**
 * Reads for Requests and Movements in progress (CM refinement, D-029). Read-only: opening a request or looking
 * at where an item is held reserves nothing and changes nothing.
 *
 * - Central Store availability per item (used with `classifyRequest` / `lineFulfilment`).
 * - Campuses holding an item In lab (request review; never student-held, reserved or moving stock).
 * - Movements: Central Store shipments and campus-to-campus transfers with accepted / flagged counts.
 *   Hand-backs from closing labs stay on Incoming.
 */
import { z } from 'zod';
import type { AuthContext } from '@/contracts/auth/context';
import { Uuid } from '@/contracts/api/common';
import {
  centralAvailabilityByItem,
  inLabHoldersByItem,
  listShipmentSummaries,
  type ShipmentFilter,
} from '@/server/repositories/read';
import { actorOf, requirePermission, type ServiceDeps } from '@/server/services/shared/context';
import { parseInput } from '@/server/services/shared/mappers';
import { shipmentSummaryView } from '@/server/services/movement/shipments-service';

const ItemIds = z.array(Uuid).max(500);
const MovementQuery = z.object({
  open: z.boolean().optional(),
  ids: z.array(Uuid).max(500).optional(),
});

/** Upper bound for one Movements screen; shipments still open never approach it at ~40 labs. */
const MOVEMENT_LIMIT = 500;

const unique = (ids: readonly string[]) => [...new Set(ids)];

export const movementReadsService = {
  /** Units With Central Manager in the Central Store, per item id (items with none are omitted). */
  async centralAvailability(
    deps: ServiceDeps,
    ctx: AuthContext,
    itemIds: unknown,
  ): Promise<Record<string, number>> {
    requirePermission(ctx, 'stock.readAll');
    const ids = unique(parseInput(ItemIds, itemIds ?? []));
    return Object.fromEntries(await centralAvailabilityByItem(deps.db, ids));
  },

  /** Campuses holding each item In lab. */
  async inLabHolders(deps: ServiceDeps, ctx: AuthContext, itemIds: unknown) {
    requirePermission(ctx, 'stock.readAll');
    const ids = unique(parseInput(ItemIds, itemIds ?? []));
    return inLabHoldersByItem(deps.db, ids);
  },

  /** Central Store shipments and transfers (newest first). Central Manager scope only (all labs). */
  async movements(deps: ServiceDeps, ctx: AuthContext, query: unknown) {
    requirePermission(ctx, 'shipment.read');
    const q = parseInput(MovementQuery, query ?? {});
    if (actorOf(ctx).labIds !== 'ALL') return [];
    const filter: ShipmentFilter = { kinds: ['CENTRAL_TO_LAB', 'LAB_TO_LAB'] };
    if (q.open) filter.states = ['RESERVED', 'IN_TRANSIT'];
    if (q.ids) filter.ids = q.ids;
    const { rows } = await listShipmentSummaries(deps.db, filter, {
      page: 1,
      pageSize: MOVEMENT_LIMIT,
    });
    return rows.map(shipmentSummaryView);
  },
};
