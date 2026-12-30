import { Boxes, Info, Plus, Send, Upload } from 'lucide-react';
import type { Metadata } from 'next';
import { INVENTORY_STATUSES, INVENTORY_STATUS_LABEL } from '@/contracts';
import { getDataSource } from '@/data-access/server';
import type { LabOption } from '@/data-access/views';
import { CENTRAL_STORE, StockGroupsQuery } from '@/data-access/views-stock';
import { formatCount } from '@/client/format';
import { parseQuery, type RawSearchParams } from '@/client/search-params';
import { StockFilters } from '@/app/(cm)/cm/stock/StockFilters';
import { StockGroupsTable } from '@/app/(cm)/cm/stock/StockGroupsTable';
import { LinkButton } from '@/components/ui/Button';
import type { ComboboxOption } from '@/components/ui/Combobox';
import { EmptyState } from '@/components/ui/EmptyState';
import { Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';

export const metadata: Metadata = { title: 'Stock' };

/**
 * Produces clean campus display names for the location filter (e.g. "Hyderabad" instead of
 * repeating "Lab"), while preserving full lab names and college disambiguation whenever
 * multiple labs share a city or shortened name.
 */
function buildLocationOptions(labs: LabOption[]): ComboboxOption[] {
  const shortKey = (name: string) => name.replace(/\s+lab$/i, '').trim() || name.trim();

  const shortCounts = new Map<string, number>();
  const fullCounts = new Map<string, number>();
  for (const lab of labs) {
    const s = shortKey(lab.name).toLowerCase();
    const f = lab.name.trim().toLowerCase();
    shortCounts.set(s, (shortCounts.get(s) ?? 0) + 1);
    fullCounts.set(f, (fullCounts.get(f) ?? 0) + 1);
  }

  return [
    { value: CENTRAL_STORE, label: 'Central Store' },
    ...labs.map((lab) => {
      const short = shortKey(lab.name);
      const shortCollides = (shortCounts.get(short.toLowerCase()) ?? 0) > 1;
      const fullCollides = (fullCounts.get(lab.name.trim().toLowerCase()) ?? 0) > 1;

      const label = fullCollides
        ? lab.collegeName
          ? `${lab.name} (${lab.collegeName})`
          : lab.name
        : shortCollides
          ? lab.name
          : short;

      const hintParts: string[] = [];
      if (
        lab.collegeName &&
        !fullCollides &&
        lab.collegeName.toLowerCase() !== label.toLowerCase()
      ) {
        hintParts.push(lab.collegeName);
      }
      if (lab.lifecycle !== 'ACTIVE') {
        hintParts.push('Not active');
      }

      return {
        value: lab.id,
        label,
        ...(hintParts.length ? { hint: hintParts.join(' · ') } : {}),
      };
    }),
  ];
}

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
  const locationOptions = buildLocationOptions(labs);

  return (
    <div className="min-w-0">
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
        <StockFilters
          locations={locationOptions}
          statuses={INVENTORY_STATUSES.map((s) => ({ value: s, label: INVENTORY_STATUS_LABEL[s] }))}
        />
      </Toolbar>
      <div className="mb-5 flex min-w-0 items-center gap-3 px-1 text-sm text-ink-2">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-sky-soft text-ink">
          <Info aria-hidden size={18} strokeWidth={1.75} />
        </span>
        <p className="max-w-4xl min-w-0">
          <strong className="font-semibold text-brand-navy">Available</strong> counts units With
          Central Manager and In lab, excluding reserved, in-transit, loaned, returned, or flagged
          units. Expand any item to see locations and responsible people.
        </p>
      </div>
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
          action={
            stock.filtered ? (
              <LinkButton href="/cm/stock">Reset filters</LinkButton>
            ) : (
              <LinkButton variant="primary" icon={Upload} href="/cm/stock/upload">
                Upload stock
              </LinkButton>
            )
          }
        >
          {stock.filtered
            ? 'Clear the search or choose another location or status.'
            : 'Upload stock or add an item to get started.'}
        </EmptyState>
      )}
      <Pagination page={stock.page} path="/cm/stock" params={sp} />
    </div>
  );
}
