import Link from 'next/link';
import type { Page } from '@/contracts';
import { formatCount } from '@/client/format';
import { withParams, type RawSearchParams } from '@/client/search-params';
import { cn } from '@/components/ui/cn';

function pages(current: number, total: number): (number | '…')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set(
    [1, total, current - 1, current, current + 1].filter((p) => p >= 1 && p <= total),
  );
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | '…')[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - (sorted[i - 1] as number) > 1) out.push('…');
    out.push(p);
  });
  return out;
}

/** Page-based pagination with shareable URLs (API_CONTRACTS §5; COMPONENT_SPECIFICATIONS §10). */
export function Pagination({
  page,
  path,
  params,
}: {
  page: Page;
  path: string;
  params: RawSearchParams;
}) {
  if (page.total === 0) return null;
  const from = (page.page - 1) * page.pageSize + 1;
  const to = Math.min(page.total, page.page * page.pageSize);
  const href = (p: number) => withParams(path, params, { page: p === 1 ? null : String(p) });
  const cell =
    'grid h-7 min-w-7 place-items-center rounded-sm border border-line bg-surface px-1.5 text-sm';
  return (
    <nav aria-label="Pagination" className="mt-3 flex items-center gap-2 text-sm text-ink-2">
      <span aria-live="polite">
        Showing {formatCount(from)}–{formatCount(to)} of {formatCount(page.total)}
      </span>
      {page.totalPages > 1 ? (
        <ol className="ml-auto flex items-center gap-1">
          <li>
            {page.page > 1 ? (
              <Link className={cell} href={href(page.page - 1)}>
                Previous
              </Link>
            ) : (
              <span className={cn(cell, 'text-ink-disabled')} aria-disabled>
                Previous
              </span>
            )}
          </li>
          {pages(page.page, page.totalPages).map((p, i) =>
            p === '…' ? (
              <li key={`gap-${i}`} aria-hidden className="px-1">
                …
              </li>
            ) : (
              <li key={p}>
                <Link
                  className={cn(cell, p === page.page && 'border-accent font-semibold text-accent')}
                  href={href(p)}
                  aria-current={p === page.page ? 'page' : undefined}
                  aria-label={`Page ${p}`}
                >
                  {p}
                </Link>
              </li>
            ),
          )}
          <li>
            {page.page < page.totalPages ? (
              <Link className={cell} href={href(page.page + 1)}>
                Next
              </Link>
            ) : (
              <span className={cn(cell, 'text-ink-disabled')} aria-disabled>
                Next
              </span>
            )}
          </li>
        </ol>
      ) : null}
    </nav>
  );
}
