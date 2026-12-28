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
            <span className="font-mono">{item.serialOrTag}</span>
          ) : (
            'No serial or tag number'
          )
        }
      />
      <div className="grid grid-cols-[minmax(300px,1fr)_2fr] items-start gap-6">
        <section aria-labelledby="details">
          <h2 id="details" className="mb-2 text-lg font-semibold">
            Details
          </h2>
          {item.imageUrl ? (
            <div className="mb-3">
              <ItemThumbnail src={item.imageUrl} alt={item.name} size="lg" />
            </div>
          ) : null}
          <dl className="grid grid-cols-[128px_1fr] gap-x-4 gap-y-2 rounded-md border border-line bg-surface p-4 text-sm">
            <dt className="text-ink-2">Unit cost</dt>
            <dd className="tabular">
              {formatMoney(item.unitCostPaise)}
              {item.unitCostPaise > AUDIT_PHOTO_THRESHOLD_PAISE ? (
                <span className="text-ink-3"> · photo needed when audited</span>
              ) : null}
            </dd>
            <dt className="text-ink-2">At your lab</dt>
            <dd>{units(view.totalQuantityAtLab)}</dd>
            <dt className="text-ink-2">Added on</dt>
            <dd>{formatDate(item.createdAt)}</dd>
            {extras.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-ink-2">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section aria-labelledby="where">
          <h2 id="where" className="mb-2 text-lg font-semibold">
            Where it is
          </h2>
          <Table caption="Where this item is at your lab and who is responsible">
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
                  <Td align="right">{formatCount(a.quantity)}</Td>
                  <Td>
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
      <section aria-labelledby="history-title" className="mt-6" id="history">
        <h2 id="history-title" className="mb-1 text-lg font-semibold">
          History at your lab
        </h2>
        <p className="mb-2 text-sm text-ink-2">
          History can&apos;t be edited or deleted. Times in IST.
        </p>
        <div className="rounded-md border border-line bg-surface">
          <HistoryTimeline
            lines={history.data.map(withShipmentNote)}
            highlightId={first(sp.entry)}
            labNames={history.labNames}
          />
        </div>
        <Pagination page={history.page} path={`/lm/items/${item.id}`} params={sp} />
      </section>
    </>
  );
}
