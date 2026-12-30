import { Layers, Lock, PackageCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { HistoryLineView } from '@/contracts';
import { getInstructorItemDetail } from '@/data-access/instructor/queries';
import { formatCount, formatDate, units } from '@/client/format';
import { first, type RawSearchParams } from '@/client/search-params';
import { HistoryTimeline } from '@/components/domain/HistoryTimeline';
import { ItemThumbnail } from '@/components/domain/ItemThumbnail';
import { Responsible } from '@/components/domain/Responsible';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { Sub, Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'Item' };

/** Movement history events carry the shipment note written at review. */
const MOVEMENT_EVENTS = new Set<HistoryLineView['eventType']>([
  'SHIPMENT_SENT',
  'ACCEPTED',
  'TRANSFER_STARTED',
  'TRANSFER_SHIPPED',
  'HANDBACK_SHIPPED',
]);

const withShipmentNote = (line: HistoryLineView): HistoryLineView =>
  line.note && line.shipmentId && MOVEMENT_EVENTS.has(line.eventType)
    ? { ...line, note: `Shipment note: ${line.note}` }
    : line;

/**
 * Instructor Item Detail: strictly read-only view of an item across the Instructor's assigned campuses,
 * plus permanent read-only history lines touching those campuses.
 */
export default async function InstructorItemDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ itemId: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const { itemId } = await params;
  const sp = await searchParams;
  const detail = await getInstructorItemDetail(itemId);
  if (!detail) notFound();

  const { item, allocations, history, labNames } = detail;
  const extras = Object.entries(item.extra);
  const campusCount = new Set(allocations.map((a) => a.lab.id)).size;
  const highlightId = first(sp.entry);

  return (
    <div className="min-w-0">
      <PageHeader
        crumbs={[{ label: 'Stock', href: '/instructor/stock' }, { label: item.name }]}
        title={item.name}
        description={
          item.serialOrTag ? (
            <span className="inline-flex flex-wrap items-center gap-2">
              <span className="inline-block rounded-full bg-neutral-bg px-3 py-1 font-mono text-xs text-ink">
                {item.serialOrTag}
              </span>
              <span>Serialized unit</span>
            </span>
          ) : (
            'Quantity-tracked equipment · No serial or tag number'
          )
        }
      />

      <div
        aria-label="Availability summary"
        className="mb-6 grid min-w-0 grid-cols-1 gap-5 sm:grid-cols-2"
      >
        <Card className="p-5">
          <div className="flex items-center gap-3 text-sm font-medium text-ink-2">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-sage text-ink">
              <PackageCheck aria-hidden="true" size={18} strokeWidth={1.75} />
            </span>

            <span>Available (In lab)</span>
          </div>
          <p
            className={
              detail.availableQuantityInScope > 0
                ? 'tabular mt-4 text-2xl font-semibold tracking-[-0.03em] text-brand-navy'
                : 'tabular mt-4 text-2xl font-semibold tracking-[-0.03em] text-ink-3'
            }
          >
            {units(detail.availableQuantityInScope)}
          </p>
          <p className="mt-1 text-xs text-ink-3">
            Units currently In lab and available for student borrowing in your assigned campuses.
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-3 text-sm font-medium text-ink-2">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-sky text-ink">
              <Layers aria-hidden="true" size={18} strokeWidth={1.75} />
            </span>

            <span>Total in assigned campuses</span>
          </div>
          <p className="tabular mt-4 text-2xl font-semibold tracking-[-0.03em] text-brand-navy">
            {units(detail.totalQuantityInScope)}
          </p>
          <p className="tabular mt-1 text-xs text-ink-3">
            {formatCount(allocations.length)}{' '}
            {allocations.length === 1 ? 'allocation' : 'allocations'} across{' '}
            {formatCount(campusCount)} {campusCount === 1 ? 'campus' : 'campuses'}.
          </p>
        </Card>
      </div>

      <div className="grid min-w-0 grid-cols-1 items-start gap-6 xl:grid-cols-[264px_minmax(0,1fr)] min-[87.5rem]:grid-cols-[310px_minmax(0,1fr)] min-[106.25rem]:grid-cols-[360px_minmax(0,1fr)]">
        <section
          aria-labelledby="item-details-heading"
          className="min-w-0 rounded-lg border border-line bg-surface p-5 shadow-card"
        >
          <h2
            id="item-details-heading"
            className="mb-4 text-lg font-semibold tracking-[-0.02em] text-ink"
          >
            Equipment details
          </h2>
          {item.imageUrl ? (
            <div className="mb-4">
              <ItemThumbnail src={item.imageUrl} alt={item.name} size="lg" />
            </div>
          ) : null}
          <dl className="grid gap-2 text-sm lg:max-xl:grid-cols-2">
            <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-3 rounded-2xl bg-[#f4f5f1] px-4 py-3">
              <dt className="text-ink-2">Tracking</dt>
              <dd className="min-w-0 font-medium text-ink">
                {item.serialOrTag ? 'Serialized unit' : 'Quantity-tracked'}
              </dd>
            </div>
            <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-3 rounded-2xl bg-[#f4f5f1] px-4 py-3">
              <dt className="text-ink-2">Serial or tag</dt>
              <dd className="min-w-0">
                {item.serialOrTag ? (
                  <span className="font-mono text-xs break-all text-ink">{item.serialOrTag}</span>
                ) : (
                  <span className="text-ink-3">None</span>
                )}
              </dd>
            </div>
            <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-3 rounded-2xl bg-[#f4f5f1] px-4 py-3">
              <dt className="text-ink-2">Added on</dt>
              <dd className="tabular min-w-0 font-medium text-ink">{formatDate(item.createdAt)}</dd>
            </div>
            {extras.map(([key, value]) => (
              <div
                key={key}
                className="grid grid-cols-[96px_minmax(0,1fr)] gap-3 rounded-2xl bg-[#f4f5f1] px-4 py-3"
              >
                <dt className="text-ink-2">{key}</dt>
                <dd className="min-w-0 font-medium break-words text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section
          aria-labelledby="allocations-heading"
          className="min-w-0 overflow-hidden rounded-lg border border-line bg-surface shadow-card"
        >
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 px-5 py-4">
            <h2
              id="allocations-heading"
              className="text-lg font-semibold tracking-[-0.02em] text-ink"
            >
              Allocations in your assigned campuses
            </h2>
            <span className="tabular rounded-full bg-neutral-bg px-3 py-1 text-xs font-medium text-ink">
              {formatCount(allocations.length)}{' '}
              {allocations.length === 1 ? 'allocation' : 'allocations'}
            </span>
          </div>
          {allocations.length > 0 ? (
            <Table
              caption="Allocations for this equipment in your assigned campuses"
              className="rounded-none! border-0! shadow-none! max-lg:[&_td]:px-2.5! max-lg:[&_th]:px-2.5! max-2xl:[&_td]:px-3.5 max-2xl:[&_th]:px-3.5 [&_td:first-child]:pl-5! [&_td:last-child]:pr-5! [&_th]:border-t [&_th:first-child]:pl-5 [&_th:last-child]:pr-5"
            >
              <thead>
                <tr>
                  <Th>Campus</Th>
                  <Th align="right">Quantity</Th>
                  <Th>Status</Th>
                  <Th>Responsible</Th>
                  <Th>Student</Th>
                </tr>
              </thead>
              <tbody>
                {allocations.map((alloc) => (
                  <Tr key={alloc.allocationId}>
                    <Td className="lg:min-w-[140px]">
                      <span className="block font-medium text-ink">{alloc.lab.name}</span>
                      {alloc.movement ? (
                        <Sub>
                          {alloc.movement.direction === 'FROM' ? 'From ' : 'To '}
                          {alloc.movement.place}
                        </Sub>
                      ) : null}
                    </Td>
                    <Td align="right" className="text-base font-semibold">
                      {formatCount(alloc.quantity)}
                    </Td>
                    <Td className="whitespace-nowrap">
                      <StatusBadge status={alloc.status} />
                    </Td>
                    <Td className="lg:min-w-[160px]">
                      <Responsible person={alloc.responsible} status={alloc.status} />
                    </Td>
                    <Td className="lg:min-w-[140px]">
                      {alloc.student ? (
                        <Link
                          href={`/instructor/students/${alloc.student.id}`}
                          className="cursor-pointer font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                        >
                          {alloc.student.name}
                        </Link>
                      ) : (
                        <span className="text-ink-3">None</span>
                      )}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <p className="border-t border-line px-6 py-8 text-center text-sm text-ink-2">
              No active allocations in your assigned campuses.
            </p>
          )}
        </section>
      </div>

      <section
        aria-labelledby="history-heading"
        className="mt-6 min-w-0 scroll-mt-20 overflow-hidden rounded-lg border border-line bg-surface shadow-card"
        id="history"
      >
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4">
          <h2 id="history-heading" className="text-lg font-semibold tracking-[-0.02em] text-ink">
            History in your assigned campuses
          </h2>
          <p className="inline-flex items-center gap-1.5 rounded-full bg-neutral-bg px-3 py-1 text-xs text-ink-2">
            <Lock aria-hidden="true" size={12} strokeWidth={1.75} className="shrink-0" />
            <span>History can&apos;t be edited or deleted. Times in IST.</span>
          </p>
        </div>
        {history.length > 0 ? (
          <div className="px-2 pb-2 [&_li:last-child>div]:border-b-0">
            <HistoryTimeline
              lines={history.map(withShipmentNote)}
              highlightId={highlightId}
              labNames={labNames}
            />
          </div>
        ) : (
          <p className="px-6 py-8 text-center text-sm text-ink-2">
            No history recorded in your assigned campuses yet.
          </p>
        )}
      </section>
    </div>
  );
}
