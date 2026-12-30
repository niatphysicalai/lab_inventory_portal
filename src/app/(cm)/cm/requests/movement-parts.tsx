import { ArrowLeftRight, ArrowRight, Building2, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import type { MovementView } from '@/data-access/views-movement';
import { formatCount } from '@/client/format';
import { displayRole } from '@/components/copy/labels';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/components/ui/cn';

export type KindFilter = 'all' | 'central' | 'transfer';

export const KIND_FILTERS: { key: KindFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'central', label: 'Central Store fulfilment' },
  { key: 'transfer', label: 'Campus-to-campus transfer' },
];

export const kindOf = (m: Pick<MovementView, 'kind'>): KindFilter =>
  m.kind === 'CENTRAL_TO_LAB' ? 'central' : 'transfer';

/** Segmented source filter links inside a tab (route-based, like Tabs). */
export function KindFilterBar({
  current,
  hrefFor,
  counts,
}: {
  current: KindFilter;
  hrefFor: (k: KindFilter) => string;
  counts?: Partial<Record<KindFilter, number>>;
}) {
  return (
    <nav aria-label="Filter by fulfilment source" className="mb-5 min-w-0">
      <div className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-[24px] border border-line bg-surface p-1 shadow-card">
        {KIND_FILTERS.map((f) => {
          const active = f.key === current;
          return (
            <Link
              key={f.key}
              href={hrefFor(f.key)}
              aria-current={active ? 'true' : undefined}
              className={cn(
                'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[13px] whitespace-nowrap transition-colors duration-150',
                active
                  ? 'bg-[#3c3c39] font-semibold text-white'
                  : 'font-medium text-ink-2 hover:bg-subtle hover:text-ink',
              )}
            >
              <span>{f.label}</span>
              {counts?.[f.key] !== undefined ? (
                <span
                  className={cn(
                    'tabular min-w-5 rounded-full px-1.5 py-1 text-center text-[11px] leading-none',
                    active
                      ? 'bg-white/20 font-semibold text-white'
                      : 'bg-neutral-bg font-semibold text-ink-2',
                  )}
                >
                  {formatCount(counts[f.key]!)}
                </span>
              ) : null}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function MovementTypeBadge({ kind }: { kind: MovementView['kind'] }) {
  return kind === 'CENTRAL_TO_LAB' ? (
    <Badge tone="info" icon={Building2}>
      Central Store
    </Badge>
  ) : (
    <Badge tone="reserved" icon={ArrowLeftRight}>
      Campus transfer
    </Badge>
  );
}

/**
 * Where a movement is and who must act next. Completing a movement (acceptance) is separate from deciding a
 * request: a request is decided when the movement is created.
 */
export function MovementProgress({ m }: { m: MovementView }) {
  const labManagerRole = displayRole('LAB_ASSOCIATE');
  const receiverName =
    m.receiver?.name ?? `the ${labManagerRole} at ${m.toLab?.name ?? 'the campus'}`;
  const remaining = m.units - m.unitsReceived;
  if (m.state === 'RESERVED')
    return (
      <div className="min-w-0 space-y-1.5">
        <StatusBadge status="RESERVED_FOR_TRANSFER" quantity={m.units} />
        <span className="block text-xs text-ink-2">Waiting for {m.sender.name} to ship</span>
      </div>
    );
  if (m.state === 'COMPLETED')
    return (
      <div className="min-w-0 space-y-1.5">
        <Badge tone="success" icon={CheckCircle2}>
          Received
        </Badge>
        <ReceivedCounts m={m} />
      </div>
    );
  return (
    <div className="min-w-0 space-y-1.5">
      <StatusBadge status="IN_TRANSIT" quantity={remaining} />
      <span className="block text-xs text-ink-2">
        In transit — waiting for {receiverName} to accept
      </span>
      <ReceivedCounts m={m} />
    </div>
  );
}

function ReceivedCounts({ m }: { m: MovementView }) {
  if (!m.unitsReceived) return null;
  return (
    <span className="tabular block text-xs text-ink-2">
      {formatCount(m.unitsAccepted)} accepted (In lab)
      {m.unitsFlagged ? (
        <>
          {' '}
          ·{' '}
          <span className="font-medium text-danger-fg">{formatCount(m.unitsFlagged)} Flagged</span>
        </>
      ) : null}
    </span>
  );
}

/** Who is responsible for the units still moving; accepted units are with the receiving Lab Manager. */
export function MovementResponsible({ m }: { m: MovementView }) {
  const labManagerRole = displayRole('LAB_ASSOCIATE');
  return (
    <div className="min-w-0">
      <span className="font-medium text-ink">{m.sender.name}</span>
      <span className="mt-0.5 block text-xs text-ink-3">
        {m.kind === 'CENTRAL_TO_LAB'
          ? 'Central Manager, until accepted'
          : `${labManagerRole} at ${m.fromLab?.name ?? 'the supplying campus'}, until accepted`}
      </span>
      {m.unitsFlagged ? (
        <span className="mt-0.5 block text-xs font-medium text-danger-fg">
          Also responsible for Flagged units
        </span>
      ) : null}
    </div>
  );
}

export function MovementRoute({ m }: { m: MovementView }) {
  const from = m.fromLab?.name ?? 'Central Store';
  const to = m.toLab?.name ?? '—';
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-1.5 font-medium text-ink">
      <span>{from}</span>
      <ArrowRight aria-hidden size={14} strokeWidth={1.75} className="shrink-0 text-ink-3" />
      <span className="sr-only">to</span>
      <span>{to}</span>
    </span>
  );
}
