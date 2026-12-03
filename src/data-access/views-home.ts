/**
 * View types for the Central Manager Home dashboard (D-029, simplified by D-030 §2). Everything here is
 * derived from real records (transfer requests, Central Manager requests, shipments, day-end records, labs).
 * Timestamps are ISO strings.
 */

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

/** One outstanding Central Manager request to a campus (D-030 §3). */
export interface DashboardCampusRequest {
  id: string;
  lab: { id: string; name: string };
  lines: { description: string; quantity: number }[];
  totalQuantity: number;
  createdAt: string;
  ageDays: number;
  /** Plain progress, e.g. "Waiting for Asha to prepare", "Prepared, waiting to ship", "On the way". */
  progress: string;
  /** True when the Lab Manager prepared fewer units than asked for. */
  partlySent: boolean;
  /** The campus's current Lab Manager (null when none is assigned). */
  responsible: string | null;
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
  /** Home holds only decisions: requests and compact exception links (D-030 §2). */
  overview: { requestsWaiting: number; campusRequests: number };
  transferRequests: { total: number; items: DashboardTransferRequest[] };
  stockRequests: { total: number; items: DashboardStockRequest[] };
  campusRequests: { total: number; items: DashboardCampusRequest[] };
  labOperations: DashboardLabOperations;
}

/** Counts shown in the sidebar. */
export interface NavCountsView {
  /** Shipments the Central Manager must receive: hand-backs and campus-request shipments in transit. */
  incoming: number;
  /** Lab Manager requests in Waiting. */
  requests: number;
  /** Open problem records (not unit quantities). */
  problems: number;
}
