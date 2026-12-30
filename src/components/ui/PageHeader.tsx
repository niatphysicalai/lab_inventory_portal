import Link from 'next/link';
import type { ReactNode } from 'react';

export interface Crumb {
  label: string;
  href?: string;
}

/** Breadcrumbs + the page's single <h1> + concise supporting description + primary/secondary actions. */
export function PageHeader({
  title,
  description,
  badge,
  actions,
  crumbs,
}: {
  title: string;
  description?: ReactNode;
  badge?: ReactNode;
  actions?: ReactNode;
  crumbs?: Crumb[];
}) {
  return (
    <div className="mb-6 border-b border-line pb-5">
      {crumbs?.length ? (
        <nav aria-label="Breadcrumb" className="mb-2">
          <ol className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-ink-3">
            {crumbs.map((c, i) => (
              <li key={`${c.label}-${i}`} className="flex items-center gap-1.5">
                {i > 0 ? (
                  <span aria-hidden className="text-line-strong">
                    /
                  </span>
                ) : null}
                {c.href && i < crumbs.length - 1 ? (
                  <Link
                    href={c.href}
                    className="transition-colors hover:text-accent hover:underline"
                  >
                    {c.label}
                  </Link>
                ) : (
                  <span
                    aria-current={i === crumbs.length - 1 ? 'page' : undefined}
                    className="text-ink-2"
                  >
                    {c.label}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-2xl font-semibold tracking-[-0.03em] text-brand-navy">
            {title}
            {badge}
          </h1>
          {description ? (
            <div className="mt-1.5 max-w-3xl text-sm leading-relaxed text-ink-2">{description}</div>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">{actions}</div>
        ) : null}
      </div>
    </div>
  );
}
