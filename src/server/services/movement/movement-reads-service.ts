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
  countIncomingForCentral,
  inLabHoldersByItem,
  listShipmentSummaries,
  requestCatalogue,
  shipmentHistory,
  type ShipmentFilter,
} from '@/server/repositories/read';
import { shipmentsRepository } from '@/server/repositories';
import { lineView } from '@/server/services/stock/stock-service';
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

  /**
   * D-030: the LAB_TO_CENTRAL shipments that fulfil Central Manager requests (by shipment id). A Lab Manager sees
   * only shipments from their own campus.
   */
  async centralRequestShipments(deps: ServiceDeps, ctx: AuthContext, ids: unknown) {
    requirePermission(ctx, 'centralRequest.read');
    const wanted = unique(parseInput(ItemIds, ids ?? []));
    if (!wanted.length) return [];
    const actor = actorOf(ctx);
    const filter: ShipmentFilter = { kind: 'LAB_TO_CENTRAL', ids: wanted };
    if (actor.labIds !== 'ALL') {
      const own = actor.labIds[0];
      if (!own) return [];
      filter.labId = own;
      filter.direction = 'OUTGOING';
    }
    const { rows } = await listShipmentSummaries(deps.db, filter, {
      page: 1,
      pageSize: MOVEMENT_LIMIT,
    });
    return rows.map(shipmentSummaryView);
  },

  /**
   * D-030: shipments waiting for the Central Manager in Incoming — closing hand-backs AND campus shipments to the
   * Central Store (LAB_TO_CENTRAL), In transit. The sidebar Incoming count should use this.
   */
  async incomingForCentralCount(deps: ServiceDeps, ctx: AuthContext): Promise<number> {
    requirePermission(ctx, 'handback.receive');
    return countIncomingForCentral(deps.db);
  },

  /** Permanent history lines of one shipment, for people who can see that shipment (lab scope). */
  async shipmentHistory(deps: ServiceDeps, ctx: AuthContext, shipmentId: string) {
    requirePermission(ctx, 'shipment.read');
    if (!Uuid.safeParse(shipmentId).success) return [];
    const found = await shipmentsRepository.findById(deps.db, shipmentId);
    if (!found) return [];
    const actor = actorOf(ctx);
    const { fromLabId, toLabId } = found.shipment;
    if (actor.labIds !== 'ALL' && !actor.labIds.some((l) => l === fromLabId || l === toLabId))
      return [];
    return (await shipmentHistory(deps.db, shipmentId)).map(lineView);
  },

  /** FR-10: item names a Lab Manager can ask for (bulk items carry their id; serialized products by name). */
  async requestCatalogue(deps: ServiceDeps, ctx: AuthContext) {
    requirePermission(ctx, 'transferRequest.create');
    return requestCatalogue(deps.db);
  },
};
