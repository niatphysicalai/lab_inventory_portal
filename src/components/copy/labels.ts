/**
 * Plain-language UI copy (DESIGN_SYSTEM §6; PRD §7, §11). Status labels themselves come from
 * src/contracts/domain/enums.ts so the exact PRD wording has one source.
 * User-facing role terminology maps LAB_ASSOCIATE → "Lab Manager" without altering backend contracts.
 */
import {
  ROLE_LABEL,
  type FlagReason,
  type HistoryEventType,
  type LabLifecycle,
  type ProblemSource,
  type Role,
  type ShipmentKind,
} from '@/contracts';

/** User-facing role label: displays "Lab Manager" for LAB_ASSOCIATE without changing enum contracts. */
export function displayRole(role: Role): string {
  if (role === 'LAB_ASSOCIATE') return 'Lab Manager';
  return ROLE_LABEL[role];
}

export const PROBLEM_SOURCE_LABEL: Record<ProblemSource, string> = {
  FLAGGED_ON_RECEIPT: 'Flagged on receipt',
  AUDIT_MISSING: 'Missing in an audit',
  RETURN_MISSING_OR_DAMAGED: 'Returned missing or damaged',
};

export const FLAG_REASON_LABEL: Record<FlagReason, string> = {
  MISSING: 'Missing',
  DAMAGED: 'Damaged',
};

export const SHIPMENT_KIND_LABEL: Record<ShipmentKind, string> = {
  CENTRAL_TO_LAB: 'Shipment to a lab',
  LAB_TO_LAB: 'Transfer between labs',
  LAB_HANDBACK: 'Hand-back from a closing lab',
  LAB_TO_CENTRAL: 'Sent to the Central Store on request',
};

/** Verb phrase used in history sentences: "<actor> <phrase>". */
export const HISTORY_PHRASE: Record<HistoryEventType, string> = {
  STOCK_CREATED: 'added the item to the central store',
  SHIPMENT_SENT: 'sent the item to a lab',
  ACCEPTED: 'accepted the item',
  FLAGGED: 'flagged the item on receipt',
  TRANSFER_STARTED: 'started a transfer to another lab',
  TRANSFER_SHIPPED: 'shipped the transfer',
  HANDBACK_SHIPPED: 'shipped the item back to the Central Manager',
  REQUEST_APPROVED_RESERVED: 'approved a student request',
  HANDED_OVER: 'handed the item over',
  STUDENT_ACCEPTED: 'accepted the item',
  RETURN_STARTED: 'returned the item',
  RETURN_ACCEPTED: 'accepted the return',
  RETURN_PROBLEM_RECORDED: 'recorded the return as missing or damaged',
  AUDIT_RESULT: 'recorded an audit result',
  STOCK_CORRECTED: 'corrected the item details',
  RESPONSIBILITY_REASSIGNED: 'reassigned responsibility',
  PREPARED_FOR_CENTRAL: 'prepared the item for the Central Store',
  SHIPPED_TO_CENTRAL: 'shipped the item to the Central Store',
};

export const LIFECYCLE_HELP: Record<LabLifecycle, string> = {
  ACTIVE: 'Active',
  CLOSING: 'Closing: items are being handed back',
  DEACTIVATED: 'Deactivated: no stock, history kept',
};

export const PENDING_WORK_LABEL = {
  TRANSFER_REQUESTS_TO_DECIDE: 'Transfer requests to decide',
  FLAGGED_ITEMS: 'Flagged items',
  LABS_CLOSING: 'Labs closing',
  LABS_NOT_CLOSED_DAY: 'Labs that have not closed the day',
} as const;

export const PENDING_DECISION_NOTE = 'awaiting a product decision';
