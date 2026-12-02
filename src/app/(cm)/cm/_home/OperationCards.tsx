import Link from 'next/link';
import type {
  DashboardIncoming,
  DashboardLabOperations,
  DashboardProblem,
} from '@/data-access/views-home';
import { Badge } from '@/components/ui/Badge';
import { buttonClass } from '@/components/ui/Button';
import { formatCount, formatDate, plural } from '@/client/format';
import { Card, CardEmpty, ageLabel } from './Card';

export function IncomingCard({
  total,
  items,
  className,
}: {
  total: number;
  items: DashboardIncoming[];
  className?: string;
}) {
  return (
    <Card
      id="home-incoming"
      title="Incoming"
      count={total}
      tone="info"
      action={{ href: '/cm/incoming', label: 'View incoming' }}
      className={className}
    >
      {items.length ? (
        <ul>
          {items.map((s) => (
            <li
              key={s.id}
              className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 last:border-b-0"
            >
              <div className="min-w-0 text-sm">
                <p className="truncate font-medium">{s.lab?.name ?? 'A campus'}</p>
                <p className="truncate text-ink-2" title={s.itemsSummary}>
                  {plural(s.units, 'unit')} · {s.itemsSummary}
                </p>
                <p className="mt-0.5 flex items-center gap-2 text-xs text-ink-3">
                  <Badge tone="info">{s.status}</Badge>
                  {s.ageDays === 0 ? 'Shipped today' : `Shipped ${ageLabel(s.ageDays)} ago`}
                </p>
              </div>
              <Link
                href={`/cm/incoming/${s.id}`}
                className={buttonClass('secondary', 'sm')}
                aria-label={`Inspect shipment from ${s.lab?.name ?? 'a campus'}`}
              >
                Inspect
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <CardEmpty>Nothing is on its way back to you.</CardEmpty>
      )}
    </Card>
  );
}

export function ProblemsCard({
  total,
  items,
  className,
}: {
  total: number;
  items: DashboardProblem[];
  className?: string;
}) {
  return (
    <Card
      id="home-problems"
      title="Problems"
      count={total}
      tone="danger"
      action={{ href: '/cm/problems', label: 'View problems' }}
      className={className}
    >
      {items.length ? (
        <ul>
          {items.map((p) => (
            <li key={p.id} className="border-b border-line last:border-b-0">
              <Link href={p.href} className="block px-4 py-2.5 text-sm hover:bg-canvas">
                <span className="font-medium">{p.sourceLabel}</span>
                <span className="text-ink-2">
                  {' '}
                  · {formatCount(p.quantity)} × {p.itemName}
                  {p.lab ? ` · ${p.lab.name}` : ''}
                </span>
                <span className="block text-xs text-ink-3">
                  Reported {formatDate(p.reportedAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <CardEmpty>No open problems.</CardEmpty>
      )}
      {total > items.length ? (
        <p className="border-t border-line px-4 py-2 text-xs text-ink-3">
          Showing the latest {items.length} of {total} open problems.
        </p>
      ) : null}
    </Card>
  );
}

const NAMES_SHOWN = 5;

export function LabOperationsCard({
  ops,
  className,
}: {
  ops: DashboardLabOperations;
  className?: string;
}) {
  const { closing, notClosedToday, activeLabs } = ops;
  const shown = notClosedToday.slice(0, NAMES_SHOWN);
  return (
    <Card id="home-lab-operations" title="Lab operations" className={className}>
      <div className="divide-y divide-line text-sm">
        <div className="px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <p className="font-medium">Labs closing</p>
            <Link href="/cm/labs?lifecycle=CLOSING" className="text-accent hover:underline">
              {plural(closing.length, 'lab')}
            </Link>
          </div>
          {closing.length ? (
            <ul className="mt-1 text-ink-2">
              {closing.map((l) => (
                <li key={l.id}>
                  <Link href={`/cm/labs/${l.id}`} className="hover:underline">
                    {l.name}
                  </Link>
                  : {plural(l.stillInLab, 'item')} still to be shipped back,{' '}
                  {formatCount(l.onTheWay)} on the way
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-3">No labs are closing.</p>
          )}
        </div>
        <div className="px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <p className="font-medium">Day not closed today</p>
            <Link
              href={`/cm/day-end?status=open&date=${ops.today}`}
              className="text-accent hover:underline"
            >
              {formatCount(notClosedToday.length)} of {formatCount(activeLabs)} active labs
            </Link>
          </div>
          {notClosedToday.length ? (
            <p className="mt-1 text-ink-2">
              {shown.map((l) => l.name).join(', ')}
              {notClosedToday.length > shown.length
                ? ` and ${notClosedToday.length - shown.length} more`
                : ''}
            </p>
          ) : (
            <p className="text-ink-3">Every active lab has closed its day.</p>
          )}
        </div>
      </div>
    </Card>
  );
}
