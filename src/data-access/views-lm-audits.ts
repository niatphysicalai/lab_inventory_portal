/**
 * Lab Manager audit, day-end and lab-closure view types and request schemas (D-030). Isomorphic: imported by
 * the services, the API routes and the pages. Contracts in `src/contracts` stay untouched.
 */
import { z } from 'zod';
import type { AuditGroup, AuditMark, ISODate, ISODateTime, UUID } from '@/contracts';
import { AUDIT_MARKS } from '@/contracts/domain/enums';
import { IsoDate, Uuid } from '@/contracts/api/common';

/* ------------------------------ Audits ------------------------------ */

export const StartAuditRequest = z.object({ auditDate: IsoDate });
export type StartAuditRequest = z.infer<typeof StartAuditRequest>;

/** `mark: null` clears a mark. A photo may be attached to any line; it is required for Present above the limit. */
export const AuditMarkInput = z.object({
  lineId: Uuid,
  mark: z.enum(AUDIT_MARKS).nullable(),
  photoId: Uuid.nullable().optional(),
});
export type AuditMarkInput = z.infer<typeof AuditMarkInput>;

export const SaveAuditMarksRequest = z.object({ marks: z.array(AuditMarkInput).min(1).max(2000) });
export type SaveAuditMarksRequest = z.infer<typeof SaveAuditMarksRequest>;

/** `marks` (optional) are saved in the same transaction, so a final submit needs one request. */
export const SubmitAuditRequest = z.object({
  expectedVersion: z.number().int().min(1),
  marks: z.array(AuditMarkInput).max(2000).optional(),
});
export type SubmitAuditRequest = z.infer<typeof SubmitAuditRequest>;

export interface LmAuditListItem {
  id: UUID;
  auditDate: ISODate;
  /** Submitted audits are final. An audit in progress is a saved draft. */
  state: 'IN_PROGRESS' | 'SUBMITTED';
  submittedAt: ISODateTime | null;
  submittedByName: string | null;
  lineCount: number;
  markedCount: number;
  missingCount: number;
}

export interface LmAuditLineView {
  id: UUID;
  itemId: UUID;
  itemName: string;
  quantity: number;
  group: AuditGroup;
  student: { id: UUID; name: string } | null;
  mark: AuditMark | null;
  photoId: UUID | null;
  /** True when the unit cost is above the photo limit: Present then needs a photo. */
  photoRequiredForPresent: boolean;
}

export interface LmAuditDetail {
  id: UUID;
  lab: { id: UUID; name: string };
  auditDate: ISODate;
  version: number;
  state: 'IN_PROGRESS' | 'SUBMITTED';
  submittedAt: ISODateTime | null;
  submittedByName: string | null;
  lines: LmAuditLineView[];
}

/* ------------------------------ Day-end ------------------------------ */

export interface LmDayEndItem {
  id: UUID;
  label: string;
  position: number;
  ticked: boolean;
}

/** Today's day-end for the signed-in lab. When `record` is set the day is closed and `items` is its saved list. */
export interface LmDayEndView {
  day: ISODate;
  lab: { id: UUID; name: string };
  /** Null when the Central Manager has not set up a checklist yet (the day can't be closed). */
  checklist: { versionId: UUID; effectiveFrom: ISODate } | null;
  items: LmDayEndItem[];
  record: { closedAt: ISODateTime; closedByName: string } | null;
}

/** Summary for Lab Manager Home (Agent 2): same data the Central Manager monitoring reads. */
export interface LmDayEndSummary {
  closed: boolean;
  /** Items ticked: all of them when closed, otherwise 0 (ticks are kept on the page until the day is closed). */
  done: number;
  total: number;
  /** The day the checklist in force began to apply. Null when no checklist exists. */
  versionEffectiveFrom: ISODate | null;
}

/* ------------------------------ Lab closure ------------------------------ */

export interface LmClosingStudentItem {
  allocationId: UUID;
  itemName: string;
  quantity: number;
  status: string;
  studentName: string | null;
}

export interface LmClosingStockLine {
  allocationId: UUID;
  version: number;
  itemId: UUID;
  itemName: string;
  quantity: number;
}

export interface LmClosingHandback {
  id: UUID;
  state: 'IN_TRANSIT' | 'RECEIVED' | string;
  shippedAt: ISODateTime | null;
  units: number;
  unitsAccepted: number;
  unitsFlagged: number;
  itemsSummary: string;
}

export interface LmClosingView {
  lab: { id: UUID; name: string; lifecycle: 'ACTIVE' | 'CLOSING' | 'DEACTIVATED' };
  /** Items students still hold (or have been given or asked for): they must be returned before the lab can close. */
  studentItems: LmClosingStudentItem[];
  /** In lab stock that can be sent back now. */
  stockToSend: LmClosingStockLine[];
  handbacks: LmClosingHandback[];
  /** What is still stopping the lab from closing, in plain words. */
  blockers: string[];
}

/** Summary for Lab Manager Home. `closing` is false for an Active lab (the rest is then zero). */
export interface LmClosingSummary {
  closing: boolean;
  studentUnits: number;
  unitsToSend: number;
  handbacksInTransit: number;
}
