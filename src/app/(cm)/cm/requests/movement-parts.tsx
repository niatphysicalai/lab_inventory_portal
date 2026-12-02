import Link from 'next/link';
import type { MovementView } from '@/data-access/views-movement';
import { formatCount } from '@/client/format';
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

/** Filter links inside a tab (route-based, like Tabs). */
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
    <nav aria-label="Filter by fulfilment" className="mb-3 flex flex-wrap gap-2">
      {KIND_FILTERS.map((f) => (
        <Link
          key={f.key}
          href={hrefFor(f.key)}
          aria-current={f.key === current ? 'true' : undefined}
          className={cn(
            'inline-flex h-7 items-center gap-1.5 rounded-sm border px-2.5 text-sm',
            f.key === current
              ? 'border-accent bg-accent text-white'
              : 'border-line-strong bg-surface text-ink-2 hover:text-ink',
          )}
        >
          {f.label}
          {counts?.[f.key] !== undefined ? (
            <span className="tabular text-xs">({formatCount(counts[f.key]!)})</span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}

export function MovementTypeBadge({ kind }: { kind: MovementView['kind'] }) {
  return kind === 'CENTRAL_TO_LAB' ? (
    <Badge tone="info">Central Store</Badge>
  ) : (
    <Badge tone="reserved">Campus transfer</Badge>
  );
}

/**
 * Where a movement is and who must act next. Completing a movement (acceptance) is separate from deciding a
 * request: a request is decided when the movement is created.
 */
export function MovementProgress({ m }: { m: MovementView }) {
  const receiverName = m.receiver?.name ?? `the Lab Associate at ${m.toLab?.name ?? 'the campus'}`;
  const remaining = m.units - m.unitsReceived;
  if (m.state === 'RESERVED')
    return (
      <>
        <StatusBadge status="RESERVED_FOR_TRANSFER" quantity={m.units} />
        <span className="mt-1 block text-ink-2">Waiting for {m.sender.name} to ship</span>
      </>
    );
  if (m.state === 'COMPLETED')
    return (
      <>
        <Badge tone="success">Received</Badge>
        <ReceivedCounts m={m} />
      </>
    );
  return (
    <>
      <StatusBadge status="IN_TRANSIT" quantity={remaining} />
      <span className="mt-1 block text-ink-2">
        In transit — waiting for {receiverName} to accept
      </span>
      <ReceivedCounts m={m} />
    </>
  );
}

function ReceivedCounts({ m }: { m: MovementView }) {
  if (!m.unitsReceived) return null;
  return (
    <span className="mt-1 block text-xs text-ink-2">
      {formatCount(m.unitsAccepted)} accepted (In lab)
      {m.unitsFlagged ? (
        <>
          {' '}
          · <span className="text-danger-fg">{formatCount(m.unitsFlagged)} Flagged</span>
        </>
      ) : null}
    </span>
  );
}

/** Who is responsible for the units still moving; accepted units are with the receiving Lab Associate. */
export function MovementResponsible({ m }: { m: MovementView }) {
  return (
    <>
      {m.sender.name}
      <span className="block text-xs text-ink-3">
        {m.kind === 'CENTRAL_TO_LAB'
          ? 'Central Manager, until accepted'
          : `Lab Associate at ${m.fromLab?.name ?? 'the supplying campus'}, until accepted`}
      </span>
      {m.unitsFlagged ? (
        <span className="block text-xs text-ink-3">Also responsible for Flagged units</span>
      ) : null}
    </>
  );
}

export function MovementRoute({ m }: { m: MovementView }) {
  return (
    <>
      {m.fromLab?.name ?? 'Central Store'} → {m.toLab?.name ?? '—'}
    </>
  );
}
