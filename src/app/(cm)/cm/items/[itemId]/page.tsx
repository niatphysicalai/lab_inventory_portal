import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AUDIT_PHOTO_THRESHOLD_PAISE, ListQuery } from '@/contracts';
import { getDataSource } from '@/data-access/server';
import { formatCount, formatDate, formatMoney, units } from '@/client/format';
import { first, parseQuery, type RawSearchParams } from '@/client/search-params';
import { CorrectItemDrawer } from '@/app/(cm)/cm/items/[itemId]/CorrectItemDrawer';
import { HistoryTimeline } from '@/components/domain/HistoryTimeline';
import { Responsible } from '@/components/domain/Responsible';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Table, Td, Th, Tr } from '@/components/ui/Table';

export const metadata: Metadata = { title: 'Item' };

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
  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Stock', href: '/cm/stock' }, { label: item.name }]}
        title={item.name}
        description={
          item.serialOrTag ? (
            <span className="font-mono">{item.serialOrTag}</span>
          ) : (
            'No serial or tag number'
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
      <div className="grid grid-cols-[minmax(300px,1fr)_2fr] items-start gap-6">
        <section aria-labelledby="details">
          <h2 id="details" className="mb-2 text-lg font-semibold">
            Details
          </h2>
          <dl className="grid grid-cols-[128px_1fr] gap-x-4 gap-y-2 rounded-md border border-line bg-surface p-4 text-sm">
            <dt className="text-ink-2">Unit cost</dt>
            <dd className="tabular">
              {formatMoney(item.unitCostPaise)}
              {item.unitCostPaise > AUDIT_PHOTO_THRESHOLD_PAISE ? (
                <span className="text-ink-3"> · photo needed when audited</span>
              ) : null}
            </dd>
            <dt className="text-ink-2">Total quantity</dt>
            <dd>{units(item.totalQuantity)}</dd>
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
          <Table caption="Where this item is and who is responsible">
            <thead>
              <tr>
                <Th align="right">Qty</Th>
                <Th>Status</Th>
                <Th>Lab</Th>
                <Th>Responsible</Th>
              </tr>
            </thead>
            <tbody>
              {item.allocations.map((a) => (
                <Tr key={a.allocationId}>
                  <Td align="right">{formatCount(a.quantity)}</Td>
                  <Td>
                    <StatusBadge status={a.status} />
                  </Td>
                  <Td>
                    {a.lab ? (
                      <Link className="text-accent hover:underline" href={`/cm/labs/${a.lab.id}`}>
                        {a.lab.name}
                      </Link>
                    ) : (
                      'Central store'
                    )}
                  </Td>
                  <Td>
                    {a.responsible.role === 'STUDENT' ? (
                      <Link
                        href={`/cm/students/${a.responsible.id}`}
                        className="text-accent hover:underline"
                      >
                        <Responsible person={a.responsible} status={a.status} />
                      </Link>
                    ) : (
                      <Responsible person={a.responsible} status={a.status} />
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </section>
      </div>
      <section aria-labelledby="history-title" className="mt-6" id="history">
        <h2 id="history-title" className="mb-1 text-lg font-semibold">
          History
        </h2>
        <p className="mb-2 text-sm text-ink-2">
          History can&apos;t be edited or deleted. Times in IST.
        </p>
        <div className="rounded-md border border-line bg-surface">
          <HistoryTimeline
            lines={history.data}
            highlightId={highlight}
            labNames={Object.fromEntries(labs.map((l) => [l.id, l.name]))}
          />
        </div>
        <Pagination page={history.page} path={`/cm/items/${item.id}`} params={sp} />
      </section>
    </>
  );
}
