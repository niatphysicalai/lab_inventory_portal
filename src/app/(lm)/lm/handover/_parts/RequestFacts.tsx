import type { ReactNode } from 'react';
import { formatDate, formatDateTime } from '@/client/format';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import type { BorrowingRequestSummary } from '@/data-access/views-lm-borrowing';
import type { InventoryStatus } from '@/contracts/domain/enums';

/** "Rahul (HYD2401)". */
export const studentLabel = (r: BorrowingRequestSummary) =>
  r.student.studentNumber ? `${r.student.name} (${r.student.studentNumber})` : r.student.name;

/** Current status badges of a request's units (usually one status). */
export function UnitStatuses({ units }: { units: BorrowingRequestSummary['units'] }) {
  const entries = Object.entries(units) as [InventoryStatus, number][];
  if (!entries.length) return <span className="text-ink-3">Nothing set aside</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {entries.map(([status, n]) => (
        <StatusBadge key={status} status={status} quantity={n} />
      ))}
    </span>
  );
}

/** The facts the Lab Manager checks before a hand-over or a return (read-only). */
export function RequestFacts({
  request: r,
  extra = [],
}: {
  request: BorrowingRequestSummary;
  extra?: [string, ReactNode][];
}) {
  const overdue = r.isOverdue;
  const rows: [string, ReactNode][] = [
    ['Student', studentLabel(r)],
    [
      'Item',
      <span key="item" className="inline-flex flex-wrap items-center gap-2">
        <span>{r.item.name}</span>
        {r.item.isConsumable ? <Badge tone="neutral">Consumable</Badge> : null}
      </span>,
    ],
    ['Serial or tag', r.item.serialOrTag ?? <span className="font-normal text-ink-3">None</span>],
    ['Quantity', r.quantity],
    ...(r.dueAt
      ? ([
          [
            'Return due',
            <span key="due" className="inline-flex flex-wrap items-center gap-2">
              <span className={overdue ? 'font-semibold text-danger-fg' : undefined}>
                {formatDate(r.dueAt)}
              </span>
              {overdue ? <Badge tone="danger">Overdue</Badge> : null}
            </span>,
          ],
        ] as [string, ReactNode][])
      : []),
    [
      'Reason',
      <span key="reason" className="break-words whitespace-pre-line">
        {r.reason}
      </span>,
    ],
    [
      'Approved by',
      r.instructor
        ? `${r.instructor.name} (Instructor)${r.approvedAt ? ` on ${formatDateTime(r.approvedAt)} IST` : ''}`
        : 'Not approved yet',
    ],
    ['Current status', <UnitStatuses key="status" units={r.units} />],
    ...extra,
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 text-sm lg:grid-cols-3 2xl:grid-cols-4">
      {rows.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs font-medium text-ink-2">{label}</dt>
          <dd className="tabular mt-1 min-w-0 font-medium break-words text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
