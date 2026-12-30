/**
 * Frontend view types.
 *
 * Most screens use the approved contracts in `src/contracts/**` directly. Where a screen needs data the
 * approved contract does not yet carry, the extension is declared HERE (never by editing contracts) and is
 * listed as a proposed contract addition (CA-xx) in docs/frontend/MOCK_DATA_CONTRACT.md §4 for the
 * system-architect to accept or reject.
 */
import type {
  AlertView,
  ApiError,
  HistoryLineView,
  ImportRow,
  PendingWorkLine,
  PersonRef,
  ShipmentSummary,
  StockListQuery,
  StockRow,
} from '@/contracts';
import type {
  DayEndRecord,
  ISODateTime,
  LabLifecycle,
  Shipment,
  ShipmentLine,
  TransferRequest,
  UUID,
} from '@/contracts';

export interface NamedRef {
  id: UUID;
  name: string;
}

/** Result of every command. Mirrors the API envelope: `{ data }` on success, `{ error }` otherwise. */
export type CommandResult<T> = { ok: true; data: T } | { ok: false; error: ApiError['error'] };

/** CA-01: options for lab pickers (Send to lab, transfers, assignment). */
export interface LabOption {
  id: UUID;
  name: string;
  collegeName: string;
  lifecycle: LabLifecycle;
  labAssociate: PersonRef | null;
  instructor: PersonRef | null;
}

/** CA-02: Home pending-work lines carry a one-line context (design S-01). */
export interface PendingWorkLineView extends PendingWorkLine {
  detail: string;
}
/** CA-03: alerts carry a plain-language message and lab name (design S-01). */
export interface AlertLineView extends AlertView {
  message: string;
  labName: string | null;
}
export interface HomeView {
  pending: PendingWorkLineView[];
  alerts: AlertLineView[];
}

/** CA-04: shipment detail lines carry item name and serial for receipt screens. */
export interface ShipmentLineView extends ShipmentLine {
  itemName: string;
  serialOrTag: string | null;
}
export interface ShipmentView extends Omit<Shipment, 'lines'> {
  fromLab: NamedRef | null;
  toLab: NamedRef | null;
  sender: PersonRef;
  lines: ShipmentLineView[];
}

/** CA-05: shipment lists show what is moving (design S-06 Open shipments, S-08 in progress). */
export interface ShipmentSummaryView extends ShipmentSummary {
  itemsSummary: string;
  units: number;
  unitsReceived: number;
}

/** CA-06: transfer requests carry lab and people names. */
export interface TransferRequestView extends TransferRequest {
  lab: NamedRef;
  requestedBy: PersonRef;
  decidedBy: PersonRef | null;
}

/** CA-07: day-end monitoring rows (contract says `{ lab; closed; record? }`, lab shape unspecified). */
export interface DayEndRowView {
  lab: { id: UUID; name: string; lifecycle: LabLifecycle };
  closed: boolean;
  record?: DayEndRecord & { closedByName: string; checklistEffectiveFrom: string };
}

/** CA-08: student log header (field visibility pending Q-43). */
export interface StudentLogView {
  student: {
    id: UUID;
    name: string;
    studentId: string | null;
    phone?: string | null;
    collegeName: string | null;
    lab: NamedRef | null;
  };
  holding: StockRow[];
  history: HistoryLineView[];
}

/** CA-09: stock list may filter to the central store (contract `labId` is a UUID only). */
export type StockQueryView = StockListQuery & { central?: boolean };

/** CA-10: dry-run of a stock file (the contract validates and saves in one call; design shows a preview first). */
export interface ImportPreview {
  fileName: string;
  rowCount: number;
  unitCount: number;
  totalValuePaise: number;
  rows: ImportRow[];
}

/** CA-11: stock correction request (endpoint is HOLD pending Q-07; descriptive fields only per design proposal). */
export interface CorrectItemRequest {
  expectedVersion: number;
  name?: string;
  unitCostPaise?: number;
  serialOrTag?: string | null;
  reason?: string;
}

/** CA-12: outcome of receiving a hand-back, including the lab lifecycle consequence (design S-07). */
export interface ReceiveResult {
  shipmentId: UUID;
  accepted: number;
  flagged: number;
  shipmentCompleted: boolean;
  lab: { id: UUID; name: string; lifecycle: LabLifecycle } | null;
}

/** CA-13: person detail adds responsibility counts (design S-03). */
export interface StaffDetailView {
  id: UUID;
  name: string;
  niatId: string;
  email: string | null;
  role: 'LAB_ASSOCIATE' | 'INSTRUCTOR';
  status: 'ACTIVE' | 'DEACTIVATED';
  labs: NamedRef[];
  version: number;
  responsibleUnits: number;
}

export type { ISODateTime };
