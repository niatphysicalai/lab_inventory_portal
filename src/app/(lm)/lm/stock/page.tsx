import { Boxes, Info } from 'lucide-react';
import type { Metadata } from 'next';
import { INVENTORY_STATUS_LABEL } from '@/contracts';
import { listLabStock } from '@/data-access/lm/stock';
import { LAB_STOCK_STATUSES, LabStockQuery } from '@/data-access/lm/stock-views';
import { formatCount } from '@/client/format';
import { parseQuery, type RawSearchParams } from '@/client/search-params';
import { EmptyState } from '@/components/ui/EmptyState';
import { SearchField, Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { LabStockTable } from '@/app/(lm)/lm/stock/LabStockTable';
import { StatusFilter } from '@/app/(lm)/lm/stock/StatusFilter';

export const metadata: Metadata = { title: 'Stock' };

/**
 * Lab Manager Stock (D-030): everything at this lab, grouped by product, read-only. The lab comes from the
 * signed-in account; the URL carries only the search text, a status and the page.
 */
export default async function LabManagerStockPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const stock = await listLabStock(parseQuery(LabStockQuery, sp));
  const total = stock.page.total;
  return (
    <>
      <PageHeader
        title="Stock"
        description="Every item at your lab, where it is and who is responsible."
      />
      <Toolbar count={`${formatCount(total)} ${total === 1 ? 'item' : 'items'}`}>
        <SearchField
          label="Search stock"
          placeholder="Search item name, serial or tag"
          className="max-w-full"
        />
        <StatusFilter
          statuses={LAB_STOCK_STATUSES.map((s) => ({ value: s, label: INVENTORY_STATUS_LABEL[s] }))}
        />
      </Toolbar>
      <p className="relative mb-5 max-w-5xl rounded-2xl bg-subtle py-3.5 pr-5 pl-12 text-sm text-ink-2">
        <Info
          aria-hidden
          size={17}
          strokeWidth={1.75}
          className="absolute top-4 left-5 text-accent"
        />
        <strong className="font-semibold text-ink">Available</strong> counts only units In lab.
        Units reserved for a student or a transfer, handed over, with a student, returned, in
        transit or flagged are not available. Open an item to see each quantity, its status and who
        is responsible.
      </p>
      {stock.data.length ? (
        <LabStockTable
          key={JSON.stringify(sp)}
          groups={stock.data}
          filtered={stock.filtered}
          caption={`Stock at your lab${stock.filtered ? ', filtered' : ''}`}
        />
      ) : (
        <EmptyState
          icon={Boxes}
          title={stock.filtered ? 'No items match these filters' : 'No stock at your lab yet'}
        >
          {stock.filtered
            ? 'Clear the search or choose another status.'
            : 'Items appear here once the Central Manager sends them and you receive them.'}
        </EmptyState>
      )}
      <Pagination page={stock.page} path="/lm/stock" params={sp} />
    </>
  );
}
