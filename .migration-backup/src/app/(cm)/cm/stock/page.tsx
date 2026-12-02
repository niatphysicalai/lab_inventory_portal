import { Boxes, Plus, Send } from 'lucide-react';
import type { Metadata } from 'next';
import { INVENTORY_STATUSES, INVENTORY_STATUS_LABEL, StockListQuery } from '@/contracts';
import { getDataSource } from '@/data-access/server';
import { formatCount } from '@/client/format';
import { first, parseQuery, type RawSearchParams } from '@/client/search-params';
import { StockTable } from '@/app/(cm)/cm/stock/StockTable';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterSelect, SearchField, Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';

export const metadata: Metadata = { title: 'Stock' };

/** S-04 Stock: every item, where it is and who is responsible (FR-07). One row per tracked quantity. */
export default async function StockPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const central = first(sp.labId) === 'central';
  const query = parseQuery(StockListQuery, central ? { ...sp, labId: undefined } : sp);
  const data = getDataSource();
  const [stock, labs] = await Promise.all([
    data.listStock({ ...query, central }),
    data.listLabOptions(),
  ]);
  const filtered = Boolean(query.q || query.labId || query.status || central);
  return (
    <>
      <PageHeader
        title="Stock"
        description="Every item, where it is and who is responsible."
        actions={
          <>
            <LinkButton icon={Send} href="/cm/send">
              Send to lab
            </LinkButton>
            <LinkButton variant="primary" icon={Plus} href="/cm/stock/upload">
              Add stock
            </LinkButton>
          </>
        }
      />
      <Toolbar
        count={`${formatCount(stock.page.total)} ${stock.page.total === 1 ? 'row' : 'rows'}`}
      >
        <SearchField label="Search stock" placeholder="Search name or serial number" />
        <FilterSelect
          label="Lab"
          param="labId"
          options={[
            { value: 'central', label: 'Central store' },
            ...labs
              .filter((l) => l.lifecycle !== 'DEACTIVATED')
              .map((l) => ({ value: l.id, label: l.name })),
          ]}
        />
        <FilterSelect
          label="Status"
          param="status"
          options={INVENTORY_STATUSES.map((s) => ({ value: s, label: INVENTORY_STATUS_LABEL[s] }))}
        />
      </Toolbar>
      {stock.data.length ? (
        <StockTable
          key={JSON.stringify(sp)}
          rows={stock.data}
          caption={`Stock${filtered ? ', filtered' : ''}`}
        />
      ) : (
        <EmptyState icon={Boxes} title={filtered ? 'No items match these filters' : 'No stock yet'}>
          {filtered
            ? 'Clear the search or choose another lab or status.'
            : 'Upload stock to start.'}
        </EmptyState>
      )}
      <Pagination page={stock.page} path="/cm/stock" params={sp} />
    </>
  );
}
