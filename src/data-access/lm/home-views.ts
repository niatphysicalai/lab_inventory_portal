/**
 * Lab Manager Home view models (D-030). Client-safe types.
 *
 * COUNT DEFINITIONS (shared by Home cards and the sidebar badges; see lm-home-service.ts):
 * - handover : approved student requests (Instructor-approved) with units Reserved for student at this lab.
 * - incoming : shipments In transit whose destination is this lab (Central Store sends and lab transfers).
 * - requests : Central Manager requests to this lab still WAITING (nothing prepared yet).
 * - toShip   : shipments RESERVED at this lab (lab-to-lab transfers and lab-to-Central-Store), ready to send.
 * - returns  : allocations Returned (a student gave them back) at this lab, waiting for the Lab Manager.
 */
export interface LmNavCounts {
  incoming: number;
  requests: number;
  toShip: number;
  handover: number;
  returns: number;
}

export interface PendingHandoverRow {
  requestId: string;
  studentName: string;
  itemName: string;
  quantity: number;
  approvedAt: string | null;
  approvedByName: string | null;
}
export interface IncomingRow {
  shipmentId: string;
  /** A lab name or "Central Store". */
  from: string;
  units: number;
  itemsSummary: string;
  shippedAt: string | null;
}
export interface CentralRequestRow {
  requestId: string;
  requestedByName: string;
  reason: string;
  units: number;
  itemsSummary: string;
  createdAt: string;
}
export interface ToShipRow {
  shipmentId: string;
  /** A lab name or "Central Store". */
  to: string;
  units: number;
  itemsSummary: string;
  createdAt: string;
}
export interface ReturnRow {
  allocationId: string;
  studentName: string;
  itemName: string;
  quantity: number;
}

export interface DayEndProgress {
  /** Items on the checklist in force today (0 when no checklist exists yet). */
  total: number;
  /** All of them when today's record exists; otherwise 0 (ticks are saved only when the day is closed). */
  done: number;
  /** True only when a day-end record exists for this lab and today. */
  closed: boolean;
  closedAt: string | null;
}

export interface LmHomeSummary {
  today: string;
  lab: { id: string; name: string; lifecycle: 'ACTIVE' | 'CLOSING' | 'DEACTIVATED' };
  handover: { total: number; rows: PendingHandoverRow[] };
  incoming: { total: number; rows: IncomingRow[] };
  requests: { total: number; rows: CentralRequestRow[] };
  toShip: { total: number; rows: ToShipRow[] };
  returns: { total: number; rows: ReturnRow[] };
  dayEnd: DayEndProgress;
  /** Sum of the five task counts (what is waiting for the Lab Manager). */
  tasksWaiting: number;
}
