/**
 * View types for Central Manager requests to campuses (D-030) and Lab Manager movement pages (Incoming,
 * Requests, To ship). Owned by the movement agent. Plain JSON shapes (ISO date strings).
 */
import type { CentralRequestState, LabLifecycle, UUID } from '@/contracts';
import type { NamedRef, ShipmentSummaryView } from '@/data-access/views';

export interface CentralRequestLineView {
  itemId: UUID;
  itemName: string;
  serialOrTag: string | null;
  quantity: number;
}

/** A Central Manager request to one campus. `state` is the request; the shipment carries progress after that. */
export interface CentralRequestView {
  id: UUID;
  lab: NamedRef & { lifecycle: LabLifecycle };
  labManager: NamedRef | null;
  requestedBy: NamedRef;
  actionedBy: NamedRef | null;
  reason: string;
  instructions: string | null;
  state: CentralRequestState;
  shortfallNote: string | null;
  actionedAt: string | null;
  resultingShipmentId: UUID | null;
  createdAt: string;
  version: number;
  lines: CentralRequestLineView[];
  requestedUnits: number;
}

/**
 * Where a request is:
 * WAITING (the Lab Manager has not prepared it) → PREPARED (reserved, waiting to ship) → IN_TRANSIT → RECEIVED.
 */
export type CentralRequestStage = 'WAITING' | 'PREPARED' | 'IN_TRANSIT' | 'RECEIVED';

export interface CentralRequestProgressView extends CentralRequestView {
  stage: CentralRequestStage;
  /** The LAB_TO_CENTRAL shipment created when the Lab Manager prepared the request. */
  shipment:
    | (ShipmentSummaryView & {
        units: number;
        unitsReceived: number;
        unitsAccepted: number;
        unitsFlagged: number;
        itemsSummary: string;
      })
    | null;
  /** Fewer units prepared than asked for (closed as "Partly sent"). */
  partlySent: boolean;
}

/** One In lab allocation at a campus (read-only; reserves nothing). */
export interface InLabStockLineView {
  allocationId: UUID;
  version: number;
  itemId: UUID;
  itemName: string;
  serialOrTag: string | null;
  unitCostPaise: number;
  quantity: number;
}

/** In lab stock grouped by product: a bulk item, or the serialized units sharing one name. */
export interface InLabStockGroupView {
  key: string;
  name: string;
  serialized: boolean;
  available: number;
  lines: InLabStockLineView[];
}

/** Summary shape for Lab Manager Home cards. */
export interface LmSummary<T> {
  count: number;
  items: T[];
}

export interface LmIncomingSummaryItem {
  shipmentId: UUID;
  kind: 'CENTRAL_TO_LAB' | 'LAB_TO_LAB';
  /** "Central Store" or the sending campus name. */
  from: string;
  units: number;
  itemsSummary: string;
  shippedAt: string | null;
  href: string;
}

export interface LmCentralRequestSummaryItem {
  requestId: UUID;
  requestedUnits: number;
  itemsSummary: string;
  reason: string;
  createdAt: string;
  href: string;
}

export interface LmToShipSummaryItem {
  shipmentId: UUID;
  kind: 'LAB_TO_LAB' | 'LAB_TO_CENTRAL';
  /** "Central Store" or the receiving campus name. */
  to: string;
  units: number;
  itemsSummary: string;
  createdAt: string;
  href: string;
}

/** FR-10 catalogue entry for "Ask for items". */
export interface CatalogueEntryView {
  itemId: UUID | null;
  name: string;
  serialized: boolean;
}

/** Plain-language source / destination of a shipment for a campus page. */
export const CENTRAL_STORE = 'Central Store';

/** Where a request is, from its state and its shipment's state (pure; isomorphic). */
export function centralRequestStage(
  state: CentralRequestState,
  shipmentState: 'RESERVED' | 'IN_TRANSIT' | 'COMPLETED' | null | undefined,
): CentralRequestStage {
  if (state === 'WAITING' || !shipmentState) return 'WAITING';
  if (shipmentState === 'RESERVED') return 'PREPARED';
  if (shipmentState === 'IN_TRANSIT') return 'IN_TRANSIT';
  return 'RECEIVED';
}

/** Groups In lab allocations by product: one bulk item, or serialized units with the same name. */
export function groupInLabStock(lines: readonly InLabStockLineView[]): InLabStockGroupView[] {
  const groups = new Map<string, InLabStockGroupView>();
  for (const l of lines) {
    const key = l.serialOrTag ? `serial:${l.itemName.trim().toLowerCase()}` : `item:${l.itemId}`;
    const g = groups.get(key) ?? {
      key,
      name: l.itemName,
      serialized: !!l.serialOrTag,
      available: 0,
      lines: [],
    };
    g.available += l.quantity;
    g.lines.push(l);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Adds the stage, the resulting shipment and "Partly sent" to a request (isomorphic). */
export function withProgress(
  request: CentralRequestView,
  shipment: CentralRequestProgressView['shipment'] | undefined,
): CentralRequestProgressView {
  const s = shipment ?? null;
  return {
    ...request,
    stage: centralRequestStage(request.state, s?.state),
    shipment: s,
    partlySent: request.state === 'ACTIONED' && !!request.shortfallNote,
  };
}
