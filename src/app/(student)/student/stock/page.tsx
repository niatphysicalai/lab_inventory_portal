import { ArrowRight, Building2, CircleAlert, Info, PackageOpen, SearchX } from 'lucide-react';
import type { Metadata } from 'next';
import { formatCount } from '@/client/format';
import { first, type RawSearchParams } from '@/client/search-params';
import { displayRole } from '@/components/copy/labels';
import { ItemThumbnail } from '@/components/domain/ItemThumbnail';
import { Badge } from '@/components/ui/Badge';
import { LinkButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { categoriesFor } from '@/domain/stock/categories';
import { FilterSelect, SearchField, Toolbar } from '@/components/ui/ListToolbar';
import { PageHeader } from '@/components/ui/PageHeader';
import { listStudentAvailableStock } from '@/data-access/student/queries';
import type { StudentCatalogItem } from '@/data-access/student/views';

export const metadata: Metadata = { title: 'Stock' };

/** Hide internal warehouse, procurement, cost, and audit columns from the student catalog. */
const INTERNAL_EXTRA_KEY =
  /(shelf|rack|bin|aisle|audit|cost|price|amount|rupee|inr|invoice|vendor|supplier|purchase|batch|internal|\bpo\b)/i;

function studentSafeExtras(extra: Record<string, string>): [string, string][] {
  return Object.entries(extra)
    .map(([key, value]): [string, string] => [key.trim(), value.trim()])
    .filter(([key, value]) => key.length > 0 && value.length > 0 && !INTERNAL_EXTRA_KEY.test(key));
}

function CatalogCard({ item }: { item: StudentCatalogItem }) {
  const extras = studentSafeExtras(item.extra);
  const requestLabel = item.serialOrTag
    ? `Request ${item.name} (${item.serialOrTag})`
    : `Request ${item.name}`;

  return (
    <Card className="flex h-full flex-col justify-between gap-4 p-4 transition-[border-color,box-shadow] duration-150 hover:border-line-strong hover:shadow-rail">
      <div className="min-w-0 space-y-2.5">
        <ItemThumbnail
          src={item.imageUrl}
          alt={item.name}
          size="lg"
          className="mb-3.5 h-40! rounded-2xl! border-0! bg-[#f4f5f1]! p-4! [&>img]:mix-blend-multiply"
        />
        <h2 className="text-lg leading-snug font-semibold tracking-[-0.02em] break-words text-ink">
          {item.name}
        </h2>

        {item.serialized && item.serialOrTag ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="neutral" className="font-mono text-[11px]">
              {item.serialOrTag}
            </Badge>
          </div>
        ) : null}

        {extras.length > 0 ? (
          <dl className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-2">
            {extras.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="inline text-ink-3">{label}: </dt>
                <dd className="inline font-medium break-words text-ink-2">{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2.5">
        <span className="tabular text-xs font-medium text-success-fg">
          {formatCount(item.availableQuantity)} available in lab
        </span>
        <LinkButton
          href={`/student/request?itemId=${encodeURIComponent(item.itemId)}`}
          variant="primary"
          size="sm"
          aria-label={requestLabel}
        >
          Request
          <ArrowRight aria-hidden="true" size={14} strokeWidth={1.75} />
        </LinkButton>
      </div>
    </Card>
  );
}

/**
 * Student Stock: friendly, campus-scoped borrowing catalog showing only equipment currently In lab
 * at the authenticated student's active campus lab.
 */
export default async function StudentStockPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const data = await listStudentAvailableStock(first(sp.q));

  if (!data.lab) {
    return (
      <div className="min-w-0">
        <PageHeader
          title="Available equipment"
          description="Browse robotics equipment available to borrow from your campus lab."
        />
        <EmptyState icon={Building2} title="No campus lab linked yet">
          No campus lab is linked to your college yet. Contact your campus coordinator or{' '}
          {displayRole('LAB_ASSOCIATE')} for help.
        </EmptyState>
      </div>
    );
  }

  if (!data.labActive) {
    return (
      <div className="min-w-0">
        <PageHeader
          title="Available equipment"
          description={`Equipment currently available in ${data.lab.name} for borrowing.`}
        />
        <EmptyState icon={CircleAlert} title={`${data.lab.name} is not accepting requests`}>
          {data.lab.name} is not currently accepting new borrowing requests.
        </EmptyState>
      </div>
    );
  }

  const category = first(sp.category);
  const categories = new Map<string, string>();
  for (const item of data.items)
    for (const label of categoriesFor(item)) categories.set(label.toLowerCase(), label);
  const visible = category
    ? data.items.filter((item) => categoriesFor(item).some((c) => c.toLowerCase() === category))
    : data.items;
  const countText =
    data.query || category
      ? `${formatCount(visible.length)} of ${formatCount(data.totalAvailableItems)} equipment ${data.totalAvailableItems === 1 ? 'item' : 'items'} available`
      : `${formatCount(visible.length)} equipment ${data.items.length === 1 ? 'item' : 'items'} available`;

  return (
    <div className="min-w-0">
      <PageHeader
        title="Available equipment"
        description={`Equipment currently available in ${data.lab.name} for borrowing.`}
      />

      <Toolbar count={countText}>
        <FilterSelect
          label="Category"
          param="category"
          allLabel="All categories"
          options={Array.from(categories, ([value, label]) => ({ value, label })).sort((a, b) =>
            a.label.localeCompare(b.label),
          )}
        />
        <SearchField
          label="Search available equipment"
          placeholder="Search robotics kits, sensors, boards…"
          className="max-w-full sm:w-[320px] sm:max-w-[360px]"
        />
      </Toolbar>

      {visible.length > 0 ? (
        <>
          <div className="mb-5 flex min-w-0 items-start gap-2.5 px-1.5 text-sm leading-relaxed text-ink-2">
            <Info
              aria-hidden="true"
              size={16}
              strokeWidth={1.75}
              className="mt-[3px] shrink-0 text-accent"
            />
            <p className="min-w-0">
              Selecting <strong className="font-semibold text-brand-navy">Request</strong> pre-fills
              the borrowing form for that item. Equipment is reserved only after your Instructor
              approves the request.
            </p>
          </div>

          <ul
            aria-label={`Available equipment in ${data.lab.name}`}
            className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:gap-5 2xl:grid-cols-4"
          >
            {visible.map((item) => (
              <li key={item.itemId} className="min-w-0">
                <CatalogCard item={item} />
              </li>
            ))}
          </ul>
        </>
      ) : data.query || category ? (
        <EmptyState
          icon={SearchX}
          title="No equipment matches these filters"
          action={
            <LinkButton href="/student/stock" variant="secondary">
              Clear filters
            </LinkButton>
          }
        >
          Try a different keyword or clear the search to browse all available equipment in{' '}
          {data.lab.name}.
        </EmptyState>
      ) : (
        <EmptyState icon={PackageOpen} title="No equipment available right now">
          No equipment is currently available to borrow in {data.lab.name}.
        </EmptyState>
      )}
    </div>
  );
}
