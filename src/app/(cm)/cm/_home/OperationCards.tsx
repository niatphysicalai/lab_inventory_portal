import { Building2, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { DashboardLabOperations } from '@/data-access/views-home';
import { Badge } from '@/components/ui/Badge';
import { formatCount, plural } from '@/client/format';
import { Card } from './Card';

const NAMES_SHOWN = 5;

/** Essential operational exceptions only: labs currently closing and incomplete day-end checklists today. */
export function LabOperationsCard({
  ops,
  className,
}: {
  ops: DashboardLabOperations;
  className?: string;
}) {
  const { closing, notClosedToday, activeLabs } = ops;
  const shown = notClosedToday.slice(0, NAMES_SHOWN);
  const remaining = notClosedToday.length - shown.length;

  return (
    <Card
      id="home-lab-operations"
      title="Operational exceptions"
      icon={Building2}
      className={className}
    >
      <div className="divide-y divide-line">
        <div className="min-w-0 px-4 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <p className="text-sm font-semibold text-ink">Labs closing</p>
              <Badge
                tone={closing.length > 0 ? 'warning' : 'neutral'}
                marker={closing.length > 0 ? '▲' : '●'}
                className="tabular"
              >
                {plural(closing.length, 'lab')}
              </Badge>
            </div>
            <Link
              href="/cm/labs?lifecycle=CLOSING"
              className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 text-xs font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
            >
              <span>View labs</span>
              <ChevronRight aria-hidden="true" size={14} strokeWidth={1.75} />
            </Link>
          </div>
          {closing.length ? (
            <ul className="mt-2.5 space-y-1.5">
              {closing.map((l) => (
                <li
                  key={l.id}
                  className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 rounded-md border border-line bg-brand-surface/60 px-2.5 py-1.5 text-xs"
                >
                  <Link
                    href={`/cm/labs/${l.id}`}
                    className="cursor-pointer font-medium text-brand-navy transition-colors duration-150 hover:text-accent hover:underline"
                  >
                    {l.name}
                  </Link>
                  <span className="tabular text-ink-2">
                    {plural(l.stillInLab, 'item')} in lab · {formatCount(l.onTheWay)} in transit
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1.5 text-xs text-ink-3">No labs are currently closing.</p>
          )}
        </div>

        <div className="min-w-0 px-4 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <p className="text-sm font-semibold text-ink">Day-end checklist pending</p>
              <Badge
                tone={notClosedToday.length > 0 ? 'warning' : 'success'}
                marker={notClosedToday.length > 0 ? '▲' : '●'}
                className="tabular"
              >
                {formatCount(notClosedToday.length)} of {formatCount(activeLabs)}
              </Badge>
            </div>
            <Link
              href={`/cm/day-end?status=open&date=${ops.today}`}
              className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 text-xs font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
            >
              <span>View checklists</span>
              <ChevronRight aria-hidden="true" size={14} strokeWidth={1.75} />
            </Link>
          </div>
          {notClosedToday.length ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {shown.map((l) => (
                <Link
                  key={l.id}
                  href={`/cm/labs/${l.id}`}
                  className="cursor-pointer rounded-sm border border-line bg-subtle px-2 py-0.5 text-xs font-medium text-ink-2 transition-colors duration-150 hover:border-accent-line hover:bg-accent-subtle hover:text-brand-navy"
                >
                  {l.name}
                </Link>
              ))}
              {remaining > 0 ? (
                <Link
                  href={`/cm/day-end?status=open&date=${ops.today}`}
                  className="tabular cursor-pointer rounded-sm border border-accent-line bg-accent-subtle px-2 py-0.5 text-xs font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                >
                  +{formatCount(remaining)} more
                </Link>
              ) : null}
            </div>
          ) : (
            <p className="mt-1.5 text-xs text-ink-3">
              Every active lab has completed today&apos;s day-end checklist.
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}
