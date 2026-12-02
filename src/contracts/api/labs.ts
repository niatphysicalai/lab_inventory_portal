/** Lab endpoints — API_CONTRACTS.md §9.2. */
import { z } from 'zod';
import { LAB_LIFECYCLES, type LabLifecycle } from '@/contracts/domain/enums';
import type { ISODate, UUID } from '@/contracts/domain/entities';
import { ExpectedVersion, ListQuery, Uuid } from '@/contracts/api/common';
import type { StockRow } from '@/contracts/api/stock';

const Text = (max: number) => z.string().trim().min(1).max(max);

export const LabListQuery = ListQuery.extend({ lifecycle: z.enum(LAB_LIFECYCLES).optional() });
export type LabListQuery = z.infer<typeof LabListQuery>;

/**
 * D-029: the College ID is no longer entered on the Create lab form. `collegeKey` stays optional for a future
 * authoritative SSO mapping; when absent the lab's SSO college mapping is pending (labs.college_key is null).
 */
export const CreateLabRequest = z.object({
  name: Text(120),
  collegeKey: Text(120).optional(),
  collegeName: Text(200),
  location: Text(200),
});
export type CreateLabRequest = z.infer<typeof CreateLabRequest>;

/** collegeKey edits are on HOLD until Q-21 is answered. */
export const UpdateLabRequest = z.object({
  expectedVersion: ExpectedVersion,
  name: Text(120).optional(),
  collegeName: Text(200).optional(),
  location: Text(200).optional(),
});
export type UpdateLabRequest = z.infer<typeof UpdateLabRequest>;

export const AssignLabStaffRequest = z.object({
  expectedVersion: ExpectedVersion,
  labAssociateId: Uuid.nullable(),
  instructorId: Uuid.nullable(),
});
export type AssignLabStaffRequest = z.infer<typeof AssignLabStaffRequest>;

export const LabLifecycleCommand = z.object({ expectedVersion: ExpectedVersion });
export type LabLifecycleCommand = z.infer<typeof LabLifecycleCommand>;

export interface PersonRef {
  id: UUID;
  name: string;
}

/** FR-19 Labs screen row. */
export interface LabSummary {
  id: UUID;
  name: string;
  collegeName: string;
  location: string;
  lifecycle: LabLifecycle;
  labAssociate: PersonRef | null;
  instructor: PersonRef | null;
  itemCount: number;
  latestAuditDate: ISODate | null;
  dayClosedToday: boolean;
  version: number;
}

export interface LabDetail extends LabSummary {
  /** null = SSO college mapping pending (D-029). */
  collegeKey: string | null;
  allocations: StockRow[];
}
