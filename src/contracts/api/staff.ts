/** Staff endpoints — API_CONTRACTS.md §9.3. */
import { z } from 'zod';
import {
  ACCOUNT_STATUSES,
  CREATABLE_STAFF_ROLES,
  type AccountStatus,
  type StaffRole,
} from '@/contracts/domain/enums';
import type { UUID } from '@/contracts/domain/entities';
import { ExpectedVersion, ListQuery } from '@/contracts/api/common';

const NiatId = z.string().trim().min(1, 'Enter a NIAT ID.').max(64);
const OptionalEmail = z
  .union([z.literal(''), z.null(), z.string().trim().toLowerCase().pipe(z.email())])
  .transform((v) => (v ? v : null))
  .optional();

export const StaffListQuery = ListQuery.extend({
  role: z.enum(CREATABLE_STAFF_ROLES).optional(),
  status: z.enum(ACCOUNT_STATUSES).optional(),
});
export type StaffListQuery = z.infer<typeof StaffListQuery>;

export const CreateStaffRequest = z.object({
  name: z.string().trim().min(1).max(120),
  niatId: NiatId,
  email: OptionalEmail,
  role: z.enum(CREATABLE_STAFF_ROLES),
});
export type CreateStaffRequest = z.infer<typeof CreateStaffRequest>;

/** Role changes are not accepted (Q-28). */
export const UpdateStaffRequest = z.object({
  expectedVersion: ExpectedVersion,
  name: z.string().trim().min(1).max(120).optional(),
  niatId: NiatId.optional(),
  email: OptionalEmail,
});
export type UpdateStaffRequest = z.infer<typeof UpdateStaffRequest>;

export const DeactivateStaffRequest = z.object({ expectedVersion: ExpectedVersion });
export type DeactivateStaffRequest = z.infer<typeof DeactivateStaffRequest>;

export interface StaffSummary {
  id: UUID;
  name: string;
  niatId: string;
  email: string | null;
  role: StaffRole;
  status: AccountStatus;
  labs: { id: UUID; name: string }[];
  version: number;
}

/** temporaryPassword delivery is pending Q-17. */
export interface CreateStaffResponse {
  staff: StaffSummary;
  temporaryPassword?: string;
}
