/** Audits, checklist, day-end — API_CONTRACTS.md §9.9. */
import { z } from 'zod';
import type { AuditGroup, AuditMark } from '@/contracts/domain/enums';
import type { ISODate, ISODateTime, UUID } from '@/contracts/domain/entities';
import { IsoDate, ListQuery, Uuid } from '@/contracts/api/common';

export const AuditListQuery = ListQuery.extend({
  labId: Uuid.optional(),
  date: IsoDate.optional(),
  from: IsoDate.optional(),
  to: IsoDate.optional(),
});
export type AuditListQuery = z.infer<typeof AuditListQuery>;

export interface AuditSummary {
  id: UUID;
  lab: { id: UUID; name: string };
  auditDate: ISODate;
  submittedBy: { id: UUID; name: string } | null;
  submittedAt: ISODateTime | null;
  lineCount: number;
  missingCount: number;
}

export interface AuditLineView {
  id: UUID;
  itemId: UUID;
  itemName: string;
  quantity: number;
  group: AuditGroup;
  student: { id: UUID; name: string } | null;
  mark: AuditMark | null;
  photoUrl: string | null;
}

export interface AuditDetail extends AuditSummary {
  lines: AuditLineView[];
}

export const ChecklistQuery = z.object({ day: IsoDate.optional() });
export type ChecklistQuery = z.infer<typeof ChecklistQuery>;

/** Order = array order. Takes effect from the next day (FR-18; day boundary TD-09 / Q-10). */
export const UpdateChecklistRequest = z.object({
  items: z
    .array(z.object({ id: Uuid.optional(), label: z.string().trim().min(1).max(200) }))
    .max(100),
});
export type UpdateChecklistRequest = z.infer<typeof UpdateChecklistRequest>;

export const DayEndQuery = z.object({ day: IsoDate, labId: Uuid.optional() });
export type DayEndQuery = z.infer<typeof DayEndQuery>;

/** LA closes the day (route in M3). */
export const CloseDayRequest = z.object({ tickedItemIds: z.array(Uuid) });
export type CloseDayRequest = z.infer<typeof CloseDayRequest>;
