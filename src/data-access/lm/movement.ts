import 'server-only';
import type { HistoryLineView } from '@/contracts';
import { requireLabManager } from '@/data-access/lm-server';
import type { ShipmentSummaryView, ShipmentView, TransferRequestView } from '@/data-access/views';
import {
  CENTRAL_STORE,
  groupInLabStock,
  withProgress,
  type CatalogueEntryView,
  type CentralRequestProgressView,
  type InLabStockGroupView,
  type LmCentralRequestSummaryItem,
  type LmIncomingSummaryItem,
  type LmSummary,
  type LmToShipSummaryItem,
} from '@/data-access/views-lm-movement';
import { shipmentsService, transfersService } from '@/server/services';
import { centralRequestsService } from '@/server/services/movement/central-requests-service';
import { movementReadsService } from '@/server/services/movement/movement-reads-service';

/**
 * Server-side reads for Lab Manager movement pages (D-030): Incoming, Requests and To ship.
 * Every function takes the signed-in Lab Manager and campus from the session (`requireLabManager`) and calls the
 * application services with that AuthContext, so permission and lab scope are re-checked on every read.
 */

const PAGE = { page: 1, pageSize: 100 } as const;

type Summary = ShipmentSummaryView & { centralRequestId?: string | null };

/* ---------------- Incoming ---------------- */

/** Shipments to this campus that are In transit (from the Central Store or another campus). Oldest first. */
export async function listLmIncoming(): Promise<Summary[]> {
  const { deps, ctx, lab } = await requireLabManager();
  const list = await shipmentsService.list(deps, ctx, {
    ...PAGE,
    labId: lab.id,
    direction: 'INCOMING',
    state: 'IN_TRANSIT',
  });
  return (list.data as Summary[])
    .filter((s) => s.kind === 'CENTRAL_TO_LAB' || s.kind === 'LAB_TO_LAB')
    .sort((a, b) => (a.shippedAt ?? a.createdAt).localeCompare(b.shippedAt ?? b.createdAt));
}

/** One shipment this campus sends or receives, with its lines and history; null when not visible. */
export async function getLmShipment(
  id: string,
): Promise<{ shipment: ShipmentView; history: HistoryLineView[] } | null> {
  const { deps, ctx } = await requireLabManager();
  const shipment = (await shipmentsService.get(deps, ctx, id)) as ShipmentView | null;
  if (!shipment) return null;
  const history = (await movementReadsService.shipmentHistory(deps, ctx, id)).map((h) =>
    h.photoId ? { ...h, photoUrl: `/api/v1/photos/${h.photoId}` } : h,
  );
  return { shipment, history };
}

/** Home card: shipments waiting for this campus to accept. */
export async function lmIncomingSummary(): Promise<LmSummary<LmIncomingSummaryItem>> {
  const rows = await listLmIncoming();
  return {
    count: rows.length,
    items: rows.map((s) => ({
      shipmentId: s.id,
      kind: s.kind as LmIncomingSummaryItem['kind'],
      from: s.fromLab?.name ?? CENTRAL_STORE,
      units: s.units,
      itemsSummary: s.itemsSummary,
      shippedAt: s.shippedAt,
      href: `/lm/incoming/${s.id}`,
    })),
  };
}

/* ---------------- Requests from the Central Manager ---------------- */

/** Central Manager requests to this campus with their progress (newest first). */
export async function listLmCentralRequests(
  state?: 'WAITING' | 'ACTIONED',
): Promise<CentralRequestProgressView[]> {
  const { deps, ctx } = await requireLabManager();
  const list = await centralRequestsService.list(deps, ctx, {
    ...PAGE,
    ...(state ? { state } : {}),
  });
  const ids = list.data.map((r) => r.resultingShipmentId).filter((x): x is string => !!x);
  const byId = new Map(
    (await movementReadsService.centralRequestShipments(deps, ctx, ids)).map((s) => [s.id, s]),
  );
  return list.data.map((r) =>
    withProgress(r, r.resultingShipmentId ? byId.get(r.resultingShipmentId) : undefined),
  );
}

/** One request to this campus, plus this campus's In lab stock of the requested items (for Prepare). */
export async function getLmCentralRequest(id: string): Promise<{
  request: CentralRequestProgressView;
  stock: InLabStockGroupView[];
} | null> {
  const { deps, ctx, lab } = await requireLabManager();
  const r = await centralRequestsService.get(deps, ctx, id);
  if (!r) return null;
  const [s] = r.resultingShipmentId
    ? await movementReadsService.centralRequestShipments(deps, ctx, [r.resultingShipmentId])
    : [];
  const stock =
    r.state === 'WAITING'
      ? groupInLabStock(
          await centralRequestsService.inLabStock(
            deps,
            ctx,
            lab.id,
            r.lines.map((l) => l.itemId),
          ),
        )
      : [];
  return { request: withProgress(r, s), stock };
}

/** Units of each item this campus holds In lab (for "available in lab" next to each request line). */
export async function lmInLabUnitsByItem(itemIds: string[]): Promise<Record<string, number>> {
  const { deps, ctx, lab } = await requireLabManager();
  if (!itemIds.length) return {};
  const rows = await centralRequestsService.inLabStock(deps, ctx, lab.id, itemIds);
  const out: Record<string, number> = {};
  for (const r of rows) out[r.itemId] = (out[r.itemId] ?? 0) + r.quantity;
  return out;
}

/** Home card: Central Manager requests this campus has not prepared yet. */
export async function lmCentralRequestsSummary(): Promise<LmSummary<LmCentralRequestSummaryItem>> {
  const rows = await listLmCentralRequests('WAITING');
  return {
    count: rows.length,
    items: rows.map((r) => ({
      requestId: r.id,
      requestedUnits: r.requestedUnits,
      itemsSummary: r.lines.map((l) => `${l.quantity} × ${l.itemName}`).join(', '),
      reason: r.reason,
      createdAt: r.createdAt,
      href: `/lm/requests/central/${r.id}`,
    })),
  };
}

/* ---------------- My requests (FR-10) ---------------- */

/** This campus's requests for items (newest first). */
export async function listLmTransferRequests(): Promise<TransferRequestView[]> {
  const { deps, ctx } = await requireLabManager();
  const list = await transfersService.listRequests(deps, ctx, PAGE);
  return (list.data as unknown as TransferRequestView[]).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
}

/** Item names a Lab Manager can ask for. */
export async function lmRequestCatalogue(): Promise<CatalogueEntryView[]> {
  const { deps, ctx } = await requireLabManager();
  return movementReadsService.requestCatalogue(deps, ctx);
}

/* ---------------- To ship ---------------- */

/** Reserved shipments from this campus: authorised transfers and prepared Central Manager requests. */
export async function listLmToShip(): Promise<Summary[]> {
  const { deps, ctx, lab } = await requireLabManager();
  const list = await shipmentsService.list(deps, ctx, {
    ...PAGE,
    labId: lab.id,
    direction: 'OUTGOING',
    state: 'RESERVED',
  });
  return (list.data as Summary[])
    .filter((s) => s.kind === 'LAB_TO_LAB' || s.kind === 'LAB_TO_CENTRAL')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Home card: items prepared or reserved at this campus, waiting to be shipped. */
export async function lmToShipSummary(): Promise<LmSummary<LmToShipSummaryItem>> {
  const rows = await listLmToShip();
  return {
    count: rows.length,
    items: rows.map((s) => ({
      shipmentId: s.id,
      kind: s.kind as LmToShipSummaryItem['kind'],
      to: s.toLab?.name ?? CENTRAL_STORE,
      units: s.units,
      itemsSummary: s.itemsSummary,
      createdAt: s.createdAt,
      href: `/lm/to-ship/${s.id}`,
    })),
  };
}
