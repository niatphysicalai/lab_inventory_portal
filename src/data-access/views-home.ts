/**
 * View types for the Central Manager Home dashboard (D-029). Everything here is derived from real records
 * (history lines, shipments, transfer requests, problems, day-end records, labs). Timestamps are ISO strings.
 */
import type { ProblemSource } from '@/contracts/domain/enums';

export interface DashboardRequestLine {
  description: string;
  quantity: number;
  /** Units With Central Manager (Central Store) for a known item; null for a free-text line. */
  centralAvailable: number | null;
}

interface DashboardRequestBase {
  id: string;
  lab: { id: string; name: string };
  lines: DashboardRequestLine[];
  requestedBy: string;
  /** Full reason; the screen truncates it and keeps the full text reachable. */
  reason: string;
  createdAt: string;
  /** Whole days waiting (0 = today). */
  ageDays: number;
}

/** A waiting request that needs a supplying campus (or a partial Central Store shipment). */
export interface DashboardTransferRequest extends DashboardRequestBase {
  /** Always null: the Central Manager chooses it at Review. Never guessed. */
  supplyingCampus: null;
  state: 'WAITING';
}

/** A waiting request the Central Store can cover in full. */
export interface DashboardStockRequest extends DashboardRequestBase {
  /** Sum of requested units. */
  totalQuantity: number;
}

export interface DashboardIncoming {
  id: string;
  lab: { id: string; name: string } | null;
  units: number;
  itemsSummary: string;
  shippedAt: string | null;
  ageDays: number;
  status: 'In transit';
}

export interface DashboardProblem {
  id: string;
  source: ProblemSource;
  /** Plain label, e.g. "Flagged on receipt". */
  sourceLabel: string;
  lab: { id: string; name: string } | null;
  itemName: string;
  quantity: number;
  reportedAt: string;
  href: string;
}

export type YesterdayKind =
  'SENT' | 'RECEIVED_BACK' | 'TRANSFER' | 'ACCEPTED' | 'FLAGGED' | 'CORRECTION' | 'OTHER';

export interface DashboardActivityEntry {
  id: string;
  kind: YesterdayKind;
  /** "Sent 20 × Arduino Uno R4 to Hyderabad" (no actor). */
  text: string;
  at: string;
  actorName: string;
  /** True when the signed-in Central Manager did it. */
  byYou: boolean;
  href: string | null;
}

export interface DashboardYesterday {
  /** The previous IST calendar day, YYYY-MM-DD. */
  day: string;
  counts: {
    /** Units sent from the Central Store to campuses. */
    sentToCampuses: number;
    /** Hand-back shipments the Central Manager received. */
    receivedBack: number;
    transfersInitiated: number;
    /** Units accepted by the Central Manager (hand-backs). */
    itemsAccepted: number;
    itemsFlagged: number;
    corrections: number;
  };
  entries: DashboardActivityEntry[];
  isEmpty: boolean;
}

export interface DashboardClosingLab {
  id: string;
  name: string;
  stillInLab: number;
  onTheWay: number;
}

export interface DashboardLabOperations {
  today: string;
  closing: DashboardClosingLab[];
  notClosedToday: { id: string; name: string }[];
  activeLabs: number;
}

export interface DashboardView {
  today: string;
  overview: { requestsWaiting: number; incoming: number; problems: number };
  transferRequests: { total: number; items: DashboardTransferRequest[] };
  stockRequests: { total: number; items: DashboardStockRequest[] };
  incoming: { total: number; items: DashboardIncoming[] };
  problems: { total: number; items: DashboardProblem[] };
  yesterday: DashboardYesterday;
  labOperations: DashboardLabOperations;
  recent: DashboardActivityEntry[];
}

/** Counts shown in the sidebar and on Home. Same definitions in both places. */
export interface NavCountsView {
  /** Hand-backs (LAB_HANDBACK) in transit waiting for the Central Manager. */
  incoming: number;
  /** Lab Associate requests in Waiting. */
  requests: number;
  /** Open problem records (not unit quantities). */
  problems: number;
}
