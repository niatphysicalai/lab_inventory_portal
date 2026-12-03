/**
 * Shared domain enumerations — 🔒 contract (docs/architecture/DATA_MODEL.md §1).
 * Code values are stable identifiers; LABELS are the exact PRD wording shown to people.
 * Changes require an approved docs/DECISIONS.md entry.
 */

export const ROLES = ['CENTRAL_MANAGER', 'LAB_ASSOCIATE', 'INSTRUCTOR', 'STUDENT'] as const;
export type Role = (typeof ROLES)[number];
export const STAFF_ROLES = ['CENTRAL_MANAGER', 'LAB_ASSOCIATE', 'INSTRUCTOR'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
/** Roles the Central Manager can create (FR-04). */
export const CREATABLE_STAFF_ROLES = ['LAB_ASSOCIATE', 'INSTRUCTOR'] as const;
export type CreatableStaffRole = (typeof CREATABLE_STAFF_ROLES)[number];

export const ROLE_LABEL: Readonly<Record<Role, string>> = {
  CENTRAL_MANAGER: 'Central Manager',
  LAB_ASSOCIATE: 'Lab Manager', // D-030: display name; the role code stays LAB_ASSOCIATE
  INSTRUCTOR: 'Instructor',
  STUDENT: 'Student',
};

/** Inventory status (PRD §4, pp. 3–4). Exactly nine values. */
export const INVENTORY_STATUSES = [
  'WITH_CENTRAL_MANAGER',
  'IN_TRANSIT',
  'IN_LAB',
  'RESERVED_FOR_STUDENT',
  'HANDED_OVER',
  'WITH_STUDENT',
  'RETURNED',
  'RESERVED_FOR_TRANSFER',
  'FLAGGED',
] as const;
export type InventoryStatus = (typeof INVENTORY_STATUSES)[number];

export const INVENTORY_STATUS_LABEL: Readonly<Record<InventoryStatus, string>> = {
  WITH_CENTRAL_MANAGER: 'With Central Manager',
  IN_TRANSIT: 'In transit',
  IN_LAB: 'In lab',
  RESERVED_FOR_STUDENT: 'Reserved for student',
  HANDED_OVER: 'Handed over',
  WITH_STUDENT: 'With student',
  RETURNED: 'Returned',
  RESERVED_FOR_TRANSFER: 'Reserved for transfer',
  FLAGGED: 'Flagged',
};

/** Statuses that can never be moved to another lab (PRD §4 p.4). */
export const NON_TRANSFERABLE_STATUSES: readonly InventoryStatus[] = [
  'RESERVED_FOR_STUDENT',
  'HANDED_OVER',
  'WITH_STUDENT',
  'RETURNED',
];

/** Lab lifecycle (FR-03). Separate from inventory status. */
export const LAB_LIFECYCLES = ['ACTIVE', 'CLOSING', 'DEACTIVATED'] as const;
export type LabLifecycle = (typeof LAB_LIFECYCLES)[number];
export const LAB_LIFECYCLE_LABEL: Readonly<Record<LabLifecycle, string>> = {
  ACTIVE: 'Active',
  CLOSING: 'Closing',
  DEACTIVATED: 'Deactivated',
};

/** Student request lifecycle (PRD §8). "Handed over" here is NOT the inventory status. */
export const REQUEST_STATUSES = [
  'WAITING',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
  'HANDED_OVER',
  'CLOSED',
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const REQUEST_STATUS_LABEL: Readonly<Record<RequestStatus, string>> = {
  WAITING: 'Waiting for approval',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
  HANDED_OVER: 'Handed over',
  CLOSED: 'Closed',
};

export const ACCOUNT_STATUSES = ['ACTIVE', 'DEACTIVATED'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

/**
 * LAB_TO_CENTRAL (D-030): a campus sends items to the Central Store because the Central Manager asked for them
 * (Central Manager request). Separate from LAB_HANDBACK, which only a Closing lab sends (FR-03).
 */
export const SHIPMENT_KINDS = [
  'CENTRAL_TO_LAB',
  'LAB_TO_LAB',
  'LAB_HANDBACK',
  'LAB_TO_CENTRAL',
] as const;
export type ShipmentKind = (typeof SHIPMENT_KINDS)[number];
/** Technical record state; display names pending TD-08. */
export const SHIPMENT_STATES = ['RESERVED', 'IN_TRANSIT', 'COMPLETED'] as const;
export type ShipmentState = (typeof SHIPMENT_STATES)[number];

/** Technical record state; display names pending Q-40 / TD-08. */
export const TRANSFER_REQUEST_STATES = ['WAITING', 'DECLINED', 'ACTIONED'] as const;
export type TransferRequestState = (typeof TRANSFER_REQUEST_STATES)[number];

/**
 * Central Manager request to a campus (D-030). WAITING: the Lab Manager has not prepared anything yet.
 * ACTIONED: the Lab Manager prepared items (full or partial, see `shortfall_note`); progress after that is the
 * linked LAB_TO_CENTRAL shipment's state (Reserved → In transit → received). Request progress is tracked
 * separately from item status.
 */
export const CENTRAL_REQUEST_STATES = ['WAITING', 'ACTIONED'] as const;
export type CentralRequestState = (typeof CENTRAL_REQUEST_STATES)[number];

/** D-030: the four handover photo positions (front, back, left side, right side). */
export const PHOTO_POSITIONS = ['FRONT', 'BACK', 'LEFT', 'RIGHT'] as const;
export type PhotoPosition = (typeof PHOTO_POSITIONS)[number];

/** Photo steps (PRD §8 p.15). */
export const PHOTO_STEPS = ['HAND_OVER', 'RETURN', 'AUDIT', 'FLAG'] as const;
export type PhotoStep = (typeof PHOTO_STEPS)[number];
export const PHOTO_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type PhotoContentType = (typeof PHOTO_CONTENT_TYPES)[number];

export const HISTORY_EVENT_TYPES = [
  'STOCK_CREATED', // pending Q-22
  'SHIPMENT_SENT',
  'ACCEPTED',
  'FLAGGED',
  'TRANSFER_STARTED',
  'TRANSFER_SHIPPED',
  'HANDBACK_SHIPPED',
  'REQUEST_APPROVED_RESERVED',
  'HANDED_OVER',
  'STUDENT_ACCEPTED',
  'RETURN_STARTED',
  'RETURN_ACCEPTED',
  'RETURN_PROBLEM_RECORDED',
  'AUDIT_RESULT',
  'STOCK_CORRECTED',
  'RESPONSIBILITY_REASSIGNED', // pending Q-12
  'PREPARED_FOR_CENTRAL', // D-030: Lab Manager prepared items the Central Manager asked for
  'SHIPPED_TO_CENTRAL', // D-030
] as const;
export type HistoryEventType = (typeof HISTORY_EVENT_TYPES)[number];

export const AUDIT_GROUPS = ['IN_LAB', 'WITH_STUDENT'] as const;
export type AuditGroup = (typeof AUDIT_GROUPS)[number];
export const AUDIT_MARKS = ['PRESENT', 'MISSING'] as const;
export type AuditMark = (typeof AUDIT_MARKS)[number];

export const PROBLEM_SOURCES = [
  'FLAGGED_ON_RECEIPT',
  'AUDIT_MISSING',
  'RETURN_MISSING_OR_DAMAGED',
] as const;
export type ProblemSource = (typeof PROBLEM_SOURCES)[number];

export const FLAG_REASONS = ['MISSING', 'DAMAGED'] as const;
export type FlagReason = (typeof FLAG_REASONS)[number];

/** ₹5,000 expressed in paise (FR-16; strict ">" vs "≥" pending Q-05). */
export const AUDIT_PHOTO_THRESHOLD_PAISE = 500_000;
