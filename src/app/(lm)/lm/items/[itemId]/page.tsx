import { Lock } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AUDIT_PHOTO_THRESHOLD_PAISE, ListQuery, type HistoryLineView } from '@/contracts';
import { getLabItem, listLabItemHistory } from '@/data-access/lm/stock';
import { formatCount, formatDate, formatMoney, units } from '@/client/format';
import { first, parseQuery, type RawSearchParams } from '@/client/search-params';
import { HistoryTimeline } from '@/components/domain/HistoryTimeline';
import { ItemThumbnail } from '@/components/domain/ItemThumbnail';
import { Responsible } from '@/components/domain/Responsible';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { cn } from '@/components/ui/cn';
import { CARD, FLUSH_TABLE } from '@/components/lm/parts';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'Item' };

/** History events that belong to a movement; their note is the movement's note written at Review (D-029). */
const MOVEMENT_EVENTS = new Set<HistoryLineView['eventType']>([
  'SHIPMENT_SENT',
  'ACCEPTED',
  'TRANSFER_STARTED',
  'TRANSFER_SHIPPED',
  'HANDBACK_SHIPPED',
]);
const withShipmentNote = (h: HistoryLineView): HistoryLineView =>
  h.note && h.shipmentId && MOVEMENT_EVENTS.has(h.eventType)
    ? { ...h, note: `Shipment note: ${h.note}` }
    : h;

/**
 * Lab Manager item page (D-030): this item at THIS lab only (quantities, status, who is responsible) and the
 * permanent history lines that involve this lab. An item with nothing at the lab is "not found".
 */
export default async function LabManagerItemPage({
  params,
  searchParams,
}: {
  params: Promise<{ itemId: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const { itemId } = await params;
  const sp = await searchParams;
  const view = await getLabItem(itemId);
  if (!view) notFound();
  const { item, allocations } = view;
  const query = parseQuery(ListQuery, { ...sp, pageSize: sp.pageSize ?? '50' });
  const history = await listLabItemHistory(item.id, query);
  const extras = Object.entries(item.extra);
  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Stock', href: '/lm/stock' }, { label: item.name }]}
        title={item.name}
        description={
          item.serialOrTag ? (
            <span className="inline-block rounded-full bg-neutral-bg px-3 py-1 font-mono text-xs text-ink">
              {item.serialOrTag}
            </span>
          ) : (
            'No serial or tag number'
          )
        }
      />
      <div className="grid min-w-0 grid-cols-1 items-start gap-6 xl:grid-cols-[320px_minmax(0,1fr)] 2xl:grid-cols-[360px_minmax(0,1fr)]">
        <section aria-labelledby="details" className={cn(CARD, 'p-5')}>
          <h2 id="details" className="mb-4 text-lg font-semibold tracking-[-0.02em] text-ink">
            Details
          </h2>
          {item.imageUrl ? (
            <div className="mb-4">
              <ItemThumbnail src={item.imageUrl} alt={item.name} size="lg" />
            </div>
          ) : null}
          <dl className="grid gap-2 text-sm md:max-xl:grid-cols-2">
            <div className="grid min-w-0 grid-cols-[96px_minmax(0,1fr)] gap-3 rounded-2xl bg-[#f4f5f1] px-4 py-3">
              <dt className="text-ink-2">Unit cost</dt>
              <dd className="tabular min-w-0 font-medium text-ink">
                {formatMoney(item.unitCostPaise)}
                {item.unitCostPaise > AUDIT_PHOTO_THRESHOLD_PAISE ? (
                  <span className="font-normal text-ink-3"> · photo needed when audited</span>
                ) : null}
              </dd>
            </div>
            <div className="grid min-w-0 grid-cols-[96px_minmax(0,1fr)] gap-3 rounded-2xl bg-[#f4f5f1] px-4 py-3">
              <dt className="text-ink-2">At your lab</dt>
              <dd className="tabular min-w-0 font-medium text-ink">
                {units(view.totalQuantityAtLab)}
              </dd>
            </div>
            <div className="grid min-w-0 grid-cols-[96px_minmax(0,1fr)] gap-3 rounded-2xl bg-[#f4f5f1] px-4 py-3">
              <dt className="text-ink-2">Added on</dt>
              <dd className="tabular min-w-0 font-medium text-ink">{formatDate(item.createdAt)}</dd>
            </div>
            {extras.map(([k, v]) => (
              <div
                key={k}
                className="grid min-w-0 grid-cols-[96px_minmax(0,1fr)] gap-3 rounded-2xl bg-[#f4f5f1] px-4 py-3"
              >
                <dt className="text-ink-2">{k}</dt>
                <dd className="min-w-0 font-medium break-words text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section aria-labelledby="where" className={cn(CARD, 'overflow-hidden')}>
          <h2 id="where" className="px-5 py-4 text-lg font-semibold tracking-[-0.02em] text-ink">
            Where it is
          </h2>
          <Table
            caption="Where this item is at your lab and who is responsible"
            className={FLUSH_TABLE}
          >
            <thead>
              <tr>
                <Th align="right">Qty</Th>
                <Th>Status</Th>
                <Th>Place</Th>
                <Th>Responsible</Th>
                <Th>Student</Th>
              </tr>
            </thead>
            <tbody>
              {allocations.map((a) => (
                <Tr key={a.allocationId}>
                  <Td align="right" className="text-base font-semibold">
                    {formatCount(a.quantity)}
                  </Td>
                  <Td className="whitespace-nowrap">
                    <StatusBadge status={a.status} />
                  </Td>
                  <Td>
                    {a.movement ? (
                      <>
                        <span className="text-ink-3">
                          {a.movement.direction === 'FROM' ? 'From ' : 'To '}
                        </span>
                        {a.movement.place}
                      </>
                    ) : (
                      <span className="text-ink-3">At this lab</span>
                    )}
                  </Td>
                  <Td>
                    <Responsible person={a.responsible} status={a.status} />
                  </Td>
                  <Td>{a.student ? a.student.name : <span className="text-ink-3">None</span>}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </section>
      </div>
      <section aria-labelledby="history-title" className="mt-6 min-w-0 scroll-mt-20" id="history">
        <div className={cn(CARD, 'overflow-hidden')}>
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4">
            <h2 id="history-title" className="text-lg font-semibold tracking-[-0.02em] text-ink">
              History at your lab
            </h2>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-neutral-bg px-3 py-1 text-xs text-ink-2">
              <Lock aria-hidden size={12} strokeWidth={1.75} className="shrink-0" />
              History can&apos;t be edited or deleted. Times in IST.
            </p>
          </div>
          <div className="px-2 pb-2">
            <HistoryTimeline
              lines={history.data.map(withShipmentNote)}
              highlightId={first(sp.entry)}
              labNames={history.labNames}
            />
          </div>
        </div>
        <Pagination page={history.page} path={`/lm/items/${item.id}`} params={sp} />
      </section>
    </>
  );
}
