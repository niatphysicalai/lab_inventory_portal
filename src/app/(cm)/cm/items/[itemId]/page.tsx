import { Calendar, Camera, Folder, IndianRupee, Layers, Lock, Tag } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AUDIT_PHOTO_THRESHOLD_PAISE, ListQuery, type HistoryLineView } from '@/contracts';
import { getDataSource } from '@/data-access/server';
import { formatCount, formatDate, formatMoney, units } from '@/client/format';
import { first, parseQuery, type RawSearchParams } from '@/client/search-params';
import { CorrectItemDrawer } from '@/app/(cm)/cm/items/[itemId]/CorrectItemDrawer';
import { HistoryTimeline } from '@/components/domain/HistoryTimeline';
import { ItemThumbnail } from '@/components/domain/ItemThumbnail';
import { Responsible } from '@/components/domain/Responsible';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { LinkButton } from '@/components/ui/Button';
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

/** S-04a Item page: details, where it is (status + responsible), permanent history (FR-07, FR-20). */
export default async function ItemPage({
  params,
  searchParams,
}: {
  params: Promise<{ itemId: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const { itemId } = await params;
  const sp = await searchParams;
  const data = getDataSource();
  const item = await data.getItem(itemId);
  if (!item) notFound();
  const query = parseQuery(ListQuery, { ...sp, pageSize: sp.pageSize ?? '50' });
  const [history, labs] = await Promise.all([
    data.listItemHistory(item.id, query),
    data.listLabOptions(),
  ]);
  const highlight = first(sp.entry);
  const extras = Object.entries(item.extra);
  const categoryEntry = extras.find(([k]) => k.toLowerCase() === 'category');
  const needsAuditPhoto = item.unitCostPaise > AUDIT_PHOTO_THRESHOLD_PAISE;
  const allocationCount = item.allocations.length;

  return (
    <div className="min-w-0">
      <PageHeader
        crumbs={[{ label: 'Stock', href: '/cm/stock' }, { label: item.name }]}
        title={item.name}
        description={
          item.serialOrTag ? (
            <span className="inline-block rounded-full bg-neutral-bg px-3 py-1 font-mono text-xs text-ink">
              {item.serialOrTag}
            </span>
          ) : (
            'Quantity-tracked item · No serial or tag number'
          )
        }
        actions={
          <CorrectItemDrawer
            item={{
              id: item.id,
              name: item.name,
              unitCostPaise: item.unitCostPaise,
              serialOrTag: item.serialOrTag,
              version: item.version,
            }}
          />
        }
      />

      <div aria-label="Item summary" className="mb-6 grid min-w-0 grid-cols-2 gap-5 xl:grid-cols-4">
        <div className="min-w-0 rounded-lg border border-line bg-surface p-5 shadow-card">
          <div className="flex items-center gap-3 text-sm font-medium text-ink-2">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-apricot text-ink">
              <IndianRupee aria-hidden size={18} strokeWidth={1.75} />
            </span>
            <span>Unit cost</span>
          </div>
          <p className="tabular mt-4 text-xl font-semibold tracking-[-0.03em] text-brand-navy">
            {formatMoney(item.unitCostPaise)}
          </p>
          {needsAuditPhoto ? (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-3">
              <Camera aria-hidden size={12} strokeWidth={1.75} className="shrink-0 text-accent" />
              <span>Photo needed when audited</span>
            </p>
          ) : null}
        </div>

        <div className="min-w-0 rounded-lg border border-line bg-surface p-5 shadow-card">
          <div className="flex items-center gap-3 text-sm font-medium text-ink-2">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-sky text-ink">
              <Layers aria-hidden size={18} strokeWidth={1.75} />
            </span>
            <span>Total units</span>
          </div>
          <p className="tabular mt-4 text-xl font-semibold tracking-[-0.03em] text-brand-navy">
            {units(item.totalQuantity)}
          </p>
          <p className="tabular mt-1 text-xs text-ink-3">
            {formatCount(allocationCount)} {allocationCount === 1 ? 'allocation' : 'allocations'}
          </p>
        </div>

        <div className="min-w-0 rounded-lg border border-line bg-surface p-5 shadow-card">
          <div className="flex items-center gap-3 text-sm font-medium text-ink-2">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-lilac text-ink">
              <Tag aria-hidden size={18} strokeWidth={1.75} />
            </span>
            <span>Serial or tag</span>
          </div>
          <p className="mt-4 text-xl font-semibold tracking-[-0.03em] break-words text-brand-navy">
            {item.serialOrTag ? (
              <span className="font-mono text-lg font-medium">{item.serialOrTag}</span>
            ) : (
              <span className="font-normal text-ink-3">None</span>
            )}
          </p>
          <p className="mt-1 text-xs text-ink-3">
            {item.serialOrTag ? 'Serialized unit' : 'Quantity-tracked'}
          </p>
        </div>

        <div className="min-w-0 rounded-lg border border-line bg-surface p-5 shadow-card">
          <div className="flex items-center gap-3 text-sm font-medium text-ink-2">
            {categoryEntry ? (
              <>
                <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-sage text-ink">
                  <Folder aria-hidden size={18} strokeWidth={1.75} />
                </span>
                <span>Category</span>
              </>
            ) : (
              <>
                <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-sage text-ink">
                  <Calendar aria-hidden size={18} strokeWidth={1.75} />
                </span>
                <span>Added on</span>
              </>
            )}
          </div>
          <p className="mt-4 text-xl font-semibold tracking-[-0.03em] break-words text-brand-navy">
            {categoryEntry ? categoryEntry[1] : formatDate(item.createdAt)}
          </p>
          <p className="mt-1 text-xs text-ink-3">
            {categoryEntry ? `Added ${formatDate(item.createdAt)}` : 'Catalogue record'}
          </p>
        </div>
      </div>

      <div className="grid min-w-0 grid-cols-1 items-start gap-6 xl:grid-cols-[264px_minmax(0,1fr)] min-[87.5rem]:grid-cols-[310px_minmax(0,1fr)] min-[106.25rem]:grid-cols-[360px_minmax(0,1fr)]">
        <section
          aria-labelledby="details"
          className="min-w-0 rounded-lg border border-line bg-surface p-5 shadow-card"
        >
          <h2 id="details" className="mb-4 text-lg font-semibold tracking-[-0.025em] text-ink">
            Details
          </h2>
          {item.imageUrl ? (
            <div className="mb-4">
              <ItemThumbnail src={item.imageUrl} alt={item.name} size="lg" />
            </div>
          ) : null}
          <dl className="grid gap-2 text-sm lg:max-xl:grid-cols-2">
            <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-3 rounded-2xl bg-[#f4f5f1] px-4 py-3">
              <dt className="text-ink-2">Unit cost</dt>
              <dd className="tabular min-w-0 font-medium break-words text-ink">
                <span className="font-medium">{formatMoney(item.unitCostPaise)}</span>
                {needsAuditPhoto ? (
                  <span className="block text-xs text-ink-3">Photo needed when audited</span>
                ) : null}
              </dd>
            </div>
            <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-3 rounded-2xl bg-[#f4f5f1] px-4 py-3">
              <dt className="text-ink-2">Total quantity</dt>
              <dd className="tabular min-w-0 font-medium text-ink">{units(item.totalQuantity)}</dd>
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
              <dd className="tabular min-w-0 font-medium break-words text-ink">
                {formatDate(item.createdAt)}
              </dd>
            </div>
            {extras.map(([k, v]) => (
              <div
                key={k}
                className="grid grid-cols-[96px_minmax(0,1fr)] gap-3 rounded-2xl bg-[#f4f5f1] px-4 py-3"
              >
                <dt className="text-ink-2">{k}</dt>
                <dd className="min-w-0 font-medium break-words text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section
          aria-labelledby="where"
          className="min-w-0 overflow-hidden rounded-lg border border-line bg-surface shadow-card"
        >
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 px-5 py-4">
            <h2 id="where" className="text-lg font-semibold tracking-[-0.025em] text-ink">
              Where it is
            </h2>
            <span className="tabular rounded-full bg-neutral-bg px-3 py-1 text-xs font-medium text-ink">
              {formatCount(allocationCount)} {allocationCount === 1 ? 'allocation' : 'allocations'}
            </span>
          </div>
          <Table
            caption="Where this item is and who is responsible"
            className="rounded-none! border-0! shadow-none! [&_th]:border-t max-2xl:[&_td]:px-3.5 max-2xl:[&_th]:px-3.5 [&_td:first-child]:pl-5 [&_th:first-child]:pl-5 [&_td:last-child]:pr-5"
          >
            <thead>
              <tr>
                <Th align="right">Qty</Th>
                <Th>Status</Th>
                <Th>Location</Th>
                <Th>Responsible</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {item.allocations.map((a) => (
                <Tr key={a.allocationId}>
                  <Td align="right" className="text-base font-semibold">
                    {formatCount(a.quantity)}
                  </Td>
                  <Td className="whitespace-nowrap">
                    <StatusBadge status={a.status} />
                  </Td>
                  <Td className="min-w-[140px]">
                    {a.lab ? (
                      <>
                        {a.status === 'IN_TRANSIT' && a.responsible.role === 'CENTRAL_MANAGER' ? (
                          <span className="text-ink-3">To </span>
                        ) : null}
                        <Link
                          className="cursor-pointer font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
                          href={`/cm/labs/${a.lab.id}`}
                        >
                          {a.lab.name}
                        </Link>
                      </>
                    ) : (
                      <span className="font-medium text-ink">Central Store</span>
                    )}
                  </Td>
                  <Td className="min-w-[150px]">
                    {a.responsible.role === 'STUDENT' ? (
                      <Link
                        href={`/cm/students/${a.responsible.id}`}
                        className="inline-block cursor-pointer text-accent transition-colors duration-150 hover:underline [&>span:first-child]:text-accent [&>span:first-child]:hover:text-accent-hover"
                      >
                        <Responsible person={a.responsible} status={a.status} />
                      </Link>
                    ) : (
                      <Responsible person={a.responsible} status={a.status} />
                    )}
                  </Td>
                  <Td align="right" className="whitespace-nowrap">
                    {a.status === 'WITH_CENTRAL_MANAGER' ? (
                      <LinkButton
                        size="sm"
                        href={`/cm/send?source=central&alloc=${a.allocationId}`}
                      >
                        Send to lab
                      </LinkButton>
                    ) : a.status === 'IN_LAB' && a.lab ? (
                      <LinkButton size="sm" href={`/cm/send?type=transfer&from=${a.lab.id}`}>
                        Transfer
                      </LinkButton>
                    ) : null}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </section>
      </div>

      <section aria-labelledby="history-title" className="mt-6 min-w-0 scroll-mt-20" id="history">
        <div className="overflow-hidden rounded-lg border border-line bg-surface shadow-card">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4">
            <h2 id="history-title" className="text-lg font-semibold tracking-[-0.025em] text-ink">
              History
            </h2>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-neutral-bg px-3 py-1 text-xs text-ink-2">
              <Lock aria-hidden size={12} strokeWidth={1.75} className="shrink-0" />
              <span>History can&apos;t be edited or deleted. Times in IST.</span>
            </p>
          </div>
          <div className="px-2 pb-2">
            <HistoryTimeline
              lines={history.data.map(withShipmentNote)}
              highlightId={highlight}
              labNames={Object.fromEntries(labs.map((l) => [l.id, l.name]))}
            />
          </div>
        </div>
        <Pagination page={history.page} path={`/cm/items/${item.id}`} params={sp} />
      </section>
    </div>
  );
}
