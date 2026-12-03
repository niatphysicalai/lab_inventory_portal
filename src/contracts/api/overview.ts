/** Home, Problems, student log — API_CONTRACTS.md §9.10. */
import { z } from 'zod';
import { PROBLEM_SOURCES, type ProblemSource } from '@/contracts/domain/enums';
import type { ISODateTime, UUID } from '@/contracts/domain/entities';
import { ListQuery, Uuid } from '@/contracts/api/common';
import type { HistoryLineView, StockRow } from '@/contracts/api/stock';

/** FR-19 Central Manager pending-work kinds. Other roles' kinds are added in their milestones. */
export const PENDING_WORK_KINDS = [
  'TRANSFER_REQUESTS_TO_DECIDE',
  'FLAGGED_ITEMS',
  'LABS_CLOSING',
  'LABS_NOT_CLOSED_DAY',
] as const;
export type PendingWorkKind = (typeof PENDING_WORK_KINDS)[number];

export interface PendingWorkLine {
  kind: PendingWorkKind;
  count: number;
  href: string;
}

/** Alert presentation pending Q-30. */
export interface AlertView {
  id: UUID;
  type: string;
  subjectType: string;
  subjectId: UUID;
  createdAt: ISODateTime;
  href: string;
}

export interface HomeResponse {
  pending: PendingWorkLine[];
  alerts: AlertView[];
}

export const ProblemListQuery = ListQuery.extend({
  labId: Uuid.optional(),
  source: z.enum(PROBLEM_SOURCES).optional(),
});
export type ProblemListQuery = z.infer<typeof ProblemListQuery>;

export interface ProblemView {
  id: UUID;
  source: ProblemSource;
  lab: { id: UUID; name: string } | null;
  item: { id: UUID; name: string };
  quantity: number;
  reportedBy: { id: UUID; name: string };
  reportedAt: ISODateTime;
  note: string | null;
  itemHistoryHref: string;
}

export interface StudentLogResponse {
  holding: StockRow[];
  history: HistoryLineView[];
}
