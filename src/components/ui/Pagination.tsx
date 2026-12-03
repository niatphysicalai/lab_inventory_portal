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

/** Page-based pagination with shareable URLs. */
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
    'grid h-8 min-w-8 cursor-pointer place-items-center rounded-md border border-line bg-surface px-2.5 text-sm transition-colors duration-150 hover:border-line-strong hover:bg-subtle';
  return (
    <nav
      aria-label="Pagination"
      className="mt-3.5 flex flex-wrap items-center gap-2 text-xs text-ink-3"
    >
      <span aria-live="polite" className="tabular font-medium">
        Showing {formatCount(from)}–{formatCount(to)} of {formatCount(page.total)}
      </span>
      {page.totalPages > 1 ? (
        <ol className="ml-auto flex flex-wrap items-center gap-1">
          <li>
            {page.page > 1 ? (
              <Link className={cell} href={href(page.page - 1)}>
                Previous
              </Link>
            ) : (
              <span
                className={cn(
                  cell,
                  'cursor-not-allowed text-ink-disabled hover:border-line hover:bg-surface',
                )}
                aria-disabled
              >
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
                  className={cn(
                    cell,
                    'tabular',
                    p === page.page &&
                      'border-accent bg-accent-subtle font-semibold text-brand-navy hover:border-accent hover:bg-accent-subtle',
                  )}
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
              <span
                className={cn(
                  cell,
                  'cursor-not-allowed text-ink-disabled hover:border-line hover:bg-surface',
                )}
                aria-disabled
              >
                Next
              </span>
            )}
          </li>
        </ol>
      ) : null}
    </nav>
  );
}
