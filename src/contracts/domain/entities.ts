/**
 * Shared domain entity interfaces — 🔒 contract (docs/architecture/DATA_MODEL.md §2).
 * Money is integer paise. Timestamps are ISO-8601 UTC strings. Days are 'YYYY-MM-DD' (Asia/Kolkata, TD-09).
 */
import type {
  AccountStatus,
  AuditGroup,
  AuditMark,
  FlagReason,
  HistoryEventType,
  InventoryStatus,
  LabLifecycle,
  PhotoContentType,
  PhotoStep,
  ProblemSource,
  RequestStatus,
  Role,
  ShipmentKind,
  ShipmentState,
  TransferRequestState,
} from './enums';

export type UUID = string;
export type ISODateTime = string;
export type ISODate = string;

export interface User {
  id: UUID;
  role: Role;
  name: string;
  /** Sign-in NIAT ID (unique case-insensitively). */
  niatId?: string | null;
  /** Optional contact email. */
  email: string | null;
  status: AccountStatus;
  /** Staff only. Pending Q-17. */
  mustChangePassword?: boolean;
  /** Student only (FR-05, §8). Read-only; written only by the SSO adapter. */
  ssoSubject?: string;
  studentId?: string | null;
  collegeId?: string | null;
  collegeName?: string | null;
  createdAt: ISODateTime;
  deactivatedAt: ISODateTime | null;
  version: number;
}

export interface Lab {
  id: UUID;
  name: string;
  location: string;
  /** Matching key to the SSO college (Q-20). Unique when set; null = SSO mapping pending (D-029). */
  collegeKey: string | null;
  collegeName: string;
  lifecycle: LabLifecycle;
  /** One Lab Associate per lab (FR-02); an LA belongs to at most one lab (Q-28). */
  labAssociateId: UUID | null;
  /** One Instructor per lab; an Instructor may cover several labs (Q-44). */
  instructorId: UUID | null;
  createdAt: ISODateTime;
  closingStartedAt: ISODateTime | null;
  deactivatedAt: ISODateTime | null;
  version: number;
}

/** PRD "Item": catalogue entry. Quantity is tracked on allocations (D-010). */
export interface Item {
  id: UUID;
  name: string;
  unitCostPaise: number;
  /** Unique when present (Q-24). */
  serialOrTag: string | null;
  /** Optional product thumbnail path/URL (e.g. /component-images/...). */
  imageUrl?: string | null;
  /** Optional spreadsheet columns. */
  extra: Record<string, string>;
  /** Equals the sum of this item's allocation quantities. */
  totalQuantity: number;
  createdById: UUID;
  createdAt: ISODateTime;
  version: number;
}

/** Tracking unit: a quantity of one item with exactly one status and one responsible person. */
export interface Allocation {
  id: UUID;
  itemId: UUID;
  quantity: number;
  status: InventoryStatus;
  responsibleUserId: UUID;
  /** Lab the allocation is at or belongs to; null when With Central Manager. */
  labId: UUID | null;
  /** Set while In transit or Reserved for transfer. */
  destinationLabId: UUID | null;
  shipmentId: UUID | null;
  studentRequestId: UUID | null;
  /** Set while Handed over, With student or Returned. */
  studentId: UUID | null;
  updatedAt: ISODateTime;
  version: number;
}

/** FR-20 — append-only. */
export interface HistoryLine {
  id: UUID;
  occurredAt: ISODateTime;
  eventType: HistoryEventType;
  actorId: UUID;
  itemId: UUID;
  allocationId: UUID;
  quantity: number;
  fromStatus: InventoryStatus | null;
  toStatus: InventoryStatus | null;
  fromResponsibleId: UUID | null;
  toResponsibleId: UUID | null;
  fromLabId: UUID | null;
  toLabId: UUID | null;
  note: string | null;
  photoId: UUID | null;
  shipmentId: UUID | null;
  studentRequestId: UUID | null;
  auditId: UUID | null;
  /** Groups the lines written by one command. */
  correlationId: UUID;
}

/** Append-only. One photo per step. */
export interface Photo {
  id: UUID;
  storageKey: string;
  sha256: string;
  contentType: PhotoContentType;
  sizeBytes: number;
  step: PhotoStep;
  uploadedById: UUID;
  createdAt: ISODateTime;
}

export interface ShipmentLine {
  id: UUID;
  shipmentId: UUID;
  itemId: UUID;
  allocationId: UUID;
  quantitySent: number;
  quantityAccepted: number;
  quantityFlagged: number;
  receivedById: UUID | null;
  receivedAt: ISODateTime | null;
  flagReason: FlagReason | null;
  flagNote: string | null;
  flagPhotoId: UUID | null;
}

/** PRD §8 "Shipment or transfer": shipments, transfers and closing-lab hand-backs. */
export interface Shipment {
  id: UUID;
  kind: ShipmentKind;
  state: ShipmentState;
  /** null = central store */
  fromLabId: UUID | null;
  /** null = central store (hand-back) */
  toLabId: UUID | null;
  createdById: UUID;
  /** Responsible while in transit. */
  senderId: UUID;
  transferRequestId: UUID | null;
  /** D-029: optional note written at Review. */
  note?: string | null;
  createdAt: ISODateTime;
  shippedAt: ISODateTime | null;
  completedAt: ISODateTime | null;
  version: number;
  lines: ShipmentLine[];
}

/** FR-10. Line shape pending Q-08. */
export interface TransferRequest {
  id: UUID;
  labId: UUID;
  requestedById: UUID;
  lines: { description: string; itemId: UUID | null; quantity: number }[];
  reason: string;
  state: TransferRequestState;
  decisionNote: string | null;
  decidedById: UUID | null;
  decidedAt: ISODateTime | null;
  resultingShipmentId: UUID | null;
  createdAt: ISODateTime;
  version: number;
}

/** FR-12/13. */
export interface StudentRequest {
  id: UUID;
  studentId: UUID;
  labId: UUID;
  itemId: UUID;
  quantity: number;
  reason: string;
  status: RequestStatus;
  instructorId: UUID | null;
  decisionNote: string | null;
  createdAt: ISODateTime;
  decidedAt: ISODateTime | null;
  version: number;
}

/** FR-16. */
export interface Audit {
  id: UUID;
  labId: UUID;
  auditDate: ISODate;
  startedById: UUID;
  submittedById: UUID | null;
  submittedAt: ISODateTime | null;
  version: number;
}

export interface AuditLine {
  id: UUID;
  auditId: UUID;
  allocationId: UUID;
  itemId: UUID;
  quantity: number;
  group: AuditGroup;
  studentId: UUID | null;
  mark: AuditMark | null;
  photoId: UUID | null;
}

/** FR-18 — one global list, versioned by effective date. */
export interface ChecklistVersion {
  id: UUID;
  effectiveFrom: ISODate;
  items: { id: UUID; label: string; position: number }[];
  createdById: UUID;
  createdAt: ISODateTime;
}

/** FR-17 — one per lab per day. */
export interface DayEndRecord {
  id: UUID;
  labId: UUID;
  day: ISODate;
  checklistVersionId: UUID;
  tickedItemIds: UUID[];
  closedById: UUID;
  closedAt: ISODateTime;
}

/** FR-22 — lifecycle pending Q-02 / Q-31. */
export interface Problem {
  id: UUID;
  source: ProblemSource;
  labId: UUID | null;
  itemId: UUID;
  allocationId: UUID;
  quantity: number;
  reportedById: UUID;
  reportedAt: ISODateTime;
  note: string | null;
  photoId: UUID | null;
  historyLineId: UUID;
}

/** §9 — read/dismiss behaviour pending Q-30. */
export interface Alert {
  id: UUID;
  recipientId: UUID;
  type: string;
  subjectType: string;
  subjectId: UUID;
  createdAt: ISODateTime;
}
