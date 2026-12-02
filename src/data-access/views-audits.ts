/** View types for the Audits and Day-End Checklist pages (D-029). Contracts stay untouched. */
import type { ISODate, LabLifecycle, UUID } from '@/contracts';
import type { DayEndRowView } from '@/data-access/views';

/** Audits page filters. `missing` keeps only audits with at least one item marked Missing. */
export interface AuditsPageQuery {
  labId?: UUID;
  from?: ISODate;
  to?: ISODate;
  missing?: '1';
  page?: number;
  pageSize?: number;
}

export interface ChecklistAnswerView {
  id: UUID;
  label: string;
  position: number;
  ticked: boolean;
}

/** One campus for one IST day. `answers` is the historical checklist version used by the record (read-only). */
export interface DayEndChecklistRowView extends DayEndRowView {
  lab: { id: UUID; name: string; lifecycle: LabLifecycle };
  answers: ChecklistAnswerView[];
}

export type DayEndStatusFilter = 'all' | 'completed' | 'open';

/** Parses the `status` URL param. `open` is also reachable as `not-completed`. */
export function parseDayEndStatus(value: string | undefined): DayEndStatusFilter {
  if (value === 'completed') return 'completed';
  if (value === 'open' || value === 'not-completed') return 'open';
  return 'all';
}

/**
 * Splits rows for the page. Counts cover Active campuses only, the same rule as Home's "labs not closed
 * today"; Closing campuses are still listed. Filtering never changes the counts.
 */
export function summariseDayEnd(rows: DayEndChecklistRowView[], status: DayEndStatusFilter) {
  const active = rows.filter((r) => r.lab.lifecycle === 'ACTIVE');
  const completed = active.filter((r) => r.closed).length;
  return {
    completed,
    notCompleted: active.length - completed,
    activeTotal: active.length,
    visible: rows.filter((r) =>
      status === 'completed' ? r.closed : status === 'open' ? !r.closed : true,
    ),
  };
}
