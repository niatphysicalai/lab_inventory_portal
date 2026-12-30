import { Boxes, Info } from 'lucide-react';
import type { Metadata } from 'next';
import { listInstructorStock } from '@/data-access/instructor/queries';
import { formatCount } from '@/client/format';
import { first, type RawSearchParams } from '@/client/search-params';
import { InstructorStockFilters } from '@/app/(instructor)/instructor/stock/_components/InstructorStockFilters';
import { InstructorStockTable } from '@/app/(instructor)/instructor/stock/_components/InstructorStockTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { SearchField, Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';

export const metadata: Metadata = { title: 'Stock' };

function parsePage(raw: string | undefined): number {
  if (!raw) return 1;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

/**
 * Instructor Stock: strictly read-only equipment availability across the Instructor's assigned campuses.
 */
export default async function InstructorStockPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const labId = first(sp.labId);
  const q = first(sp.q);
  const status = first(sp.status);
  const page = parsePage(first(sp.page));

  const stock = await listInstructorStock({ labId, q, status, page });
  const total = stock.page.total;

  return (
    <div className="min-w-0">
      <PageHeader
        title="Stock"
        description="Read-only equipment availability across your assigned campuses to help you review student requests."
      />

      <Toolbar count={`${formatCount(total)} ${total === 1 ? 'item' : 'items'}`}>
        <SearchField
          label="Search stock"
          placeholder="Search equipment name, serial or tag"
          className="w-full max-w-[300px] min-w-[200px] sm:w-[260px]"
        />
        <InstructorStockFilters assignedLabs={stock.assignedLabs} />
      </Toolbar>

      <div className="mb-5 flex min-w-0 items-center gap-3 px-1 text-sm text-ink-2">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-sky-soft text-ink">
          <Info aria-hidden="true" size={18} strokeWidth={1.75} />
        </span>
        <p className="max-w-4xl min-w-0">
          <strong className="font-semibold text-brand-navy">Available</strong> counts only units{' '}
          <strong className="font-semibold text-brand-navy">In lab</strong>. Units reserved for a
          student or a transfer, handed over, with a student, returned, in transit or flagged are
          not available to borrow.
        </p>
      </div>

      {stock.data.length > 0 ? (
        <InstructorStockTable
          key={JSON.stringify({ labId, q, status, page })}
          groups={stock.data}
          filtered={stock.filtered}
          searchQuery={q}
          caption={`Equipment availability across your assigned campuses${stock.filtered ? ', filtered' : ''}`}
        />
      ) : (
        <EmptyState
          icon={Boxes}
          title={
            stock.filtered
              ? 'No equipment matches these filters'
              : 'No stock in your assigned campuses yet'
          }
        >
          {stock.filtered
            ? 'Try clearing the search text or choosing a different campus or status.'
            : 'Equipment appears here once it is allocated to one of your assigned campuses.'}
        </EmptyState>
      )}

      <Pagination page={stock.page} path="/instructor/stock" params={sp} />
    </div>
  );
}
