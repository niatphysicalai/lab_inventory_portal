import { Boxes, Plus, Send, Upload } from 'lucide-react';
import type { Metadata } from 'next';
import { INVENTORY_STATUSES, INVENTORY_STATUS_LABEL } from '@/contracts';
import { getDataSource } from '@/data-access/server';
import { CENTRAL_STORE, StockGroupsQuery } from '@/data-access/views-stock';
import { formatCount } from '@/client/format';
import { parseQuery, type RawSearchParams } from '@/client/search-params';
import { StockFilters } from '@/app/(cm)/cm/stock/StockFilters';
import { StockGroupsTable } from '@/app/(cm)/cm/stock/StockGroupsTable';
import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { SearchField, Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';

export const metadata: Metadata = { title: 'Stock' };

/**
 * S-04 Stock (FR-07), grouped by product (CM refinement). One row per product with totals; the breakdown lists
 * every allocation with its quantity, place, exact status and the one responsible person.
 */
export default async function StockPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const query = parseQuery(StockGroupsQuery, sp);
  const data = getDataSource();
  const [stock, labs] = await Promise.all([data.listStockGroups(query), data.listLabOptions()]);
  const total = stock.page.total;
  return (
    <>
      <PageHeader
        title="Stock"
        description="Every item, where it is and who is responsible."
        actions={
          <>
            <LinkButton icon={Send} href="/cm/send?source=central">
              Send from Central Store
            </LinkButton>
            <LinkButton icon={Upload} href="/cm/stock/upload">
              Upload stock
            </LinkButton>
            <LinkButton variant="primary" icon={Plus} href="/cm/stock/upload?tab=one">
              Add stock
            </LinkButton>
          </>
        }
      />
      <Toolbar count={`${formatCount(total)} ${total === 1 ? 'item' : 'items'}`}>
        <SearchField
          label="Search stock"
          placeholder="Search item name, serial or tag"
          className="max-w-full"
        />
        <StockFilters
          locations={[
            { value: CENTRAL_STORE, label: 'Central Store' },
            ...labs.map((l) => ({
              value: l.id,
              label: l.name,
              ...(l.lifecycle === 'ACTIVE' ? {} : { hint: 'Not active' }),
            })),
          ]}
          statuses={INVENTORY_STATUSES.map((s) => ({ value: s, label: INVENTORY_STATUS_LABEL[s] }))}
        />
      </Toolbar>
      <p className="mb-3 text-sm text-ink-2">
        <strong className="font-medium text-ink">Available</strong> counts units With Central
        Manager in the Central Store and units In lab. Units reserved for a student or a transfer,
        handed over, with a student, returned, in transit or flagged are not available. Open an item
        to see each quantity, its status and who is responsible.
      </p>
      {stock.data.length ? (
        <StockGroupsTable
          key={JSON.stringify(sp)}
          groups={stock.data}
          filtered={stock.filtered}
          caption={`Stock by item${stock.filtered ? ', filtered' : ''}`}
        />
      ) : (
        <EmptyState
          icon={Boxes}
          title={stock.filtered ? 'No items match these filters' : 'No stock yet'}
        >
          {stock.filtered
            ? 'Clear the search or choose another location or status.'
            : 'Upload stock to start.'}
        </EmptyState>
      )}
      <Pagination page={stock.page} path="/cm/stock" params={sp} />
    </>
  );
}
