import { Building2, CheckCircle2, ChevronRight, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import type { DashboardLabOperations } from '@/data-access/views-home';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/components/ui/cn';
import { formatCount, plural } from '@/client/format';
import { Card } from './Card';

const NAMES_SHOWN = 5;

const TILE = 'min-w-0 rounded-2xl p-4';
/** Status shown as the tile's big number; the tile fill carries the tone. */
const BIG =
  'tabular h-auto! gap-2! border-0! bg-transparent! px-0! text-2xl! tracking-[-0.03em] text-ink! [&_svg]:size-5!';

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
      iconClassName="bg-sage"
      className={className}
    >
      <div className="space-y-3">
        <div className={cn(TILE, closing.length > 0 ? 'bg-apricot/35' : 'bg-[#f4f5f1]')}>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="flex min-w-0 flex-col items-start gap-1">
              <p className="text-sm font-medium text-ink-2">Labs closing</p>
              <Badge
                tone={closing.length > 0 ? 'warning' : 'neutral'}
                icon={closing.length > 0 ? TriangleAlert : CheckCircle2}
                className={BIG}
              >
                {plural(closing.length, 'lab')}
              </Badge>
            </div>
            <Link
              href="/cm/labs?lifecycle=CLOSING"
              className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 pb-2 text-sm font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
            >
              <span>View labs</span>
              <ChevronRight aria-hidden="true" size={14} strokeWidth={1.75} />
            </Link>
          </div>
          {closing.length ? (
            <ul className="mt-3 space-y-1.5">
              {closing.map((l) => (
                <li
                  key={l.id}
                  className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 rounded-md bg-surface px-3 py-2 text-xs"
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
            <p className="mt-1.5 text-xs text-ink-2">No labs are currently closing.</p>
          )}
        </div>

        <div className={cn(TILE, notClosedToday.length > 0 ? 'bg-apricot/35' : 'bg-sage/35')}>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="flex min-w-0 flex-col items-start gap-1">
              <p className="text-sm font-medium text-ink-2">Day-end checklist pending</p>
              <Badge
                tone={notClosedToday.length > 0 ? 'warning' : 'success'}
                icon={notClosedToday.length > 0 ? TriangleAlert : CheckCircle2}
                className={BIG}
              >
                {formatCount(notClosedToday.length)} of {formatCount(activeLabs)}
              </Badge>
            </div>
            <Link
              href={`/cm/day-end?status=open&date=${ops.today}`}
              className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 pb-2 text-sm font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
            >
              <span>View checklists</span>
              <ChevronRight aria-hidden="true" size={14} strokeWidth={1.75} />
            </Link>
          </div>
          {notClosedToday.length ? (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {shown.map((l) => (
                <Link
                  key={l.id}
                  href={`/cm/labs/${l.id}`}
                  className="cursor-pointer max-w-full truncate rounded-full bg-surface px-3 py-1 text-xs font-medium text-ink transition-colors duration-150 hover:bg-sky-soft"
                >
                  {l.name}
                </Link>
              ))}
              {remaining > 0 ? (
                <Link
                  href={`/cm/day-end?status=open&date=${ops.today}`}
                  className="tabular cursor-pointer rounded-full bg-accent-subtle px-3 py-1 text-xs font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                >
                  +{formatCount(remaining)} more
                </Link>
              ) : null}
            </div>
          ) : (
            <p className="mt-1.5 text-xs text-ink-2">
              Every active lab has completed today&apos;s day-end checklist.
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}
