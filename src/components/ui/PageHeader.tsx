import Link from 'next/link';
import type { ReactNode } from 'react';

export interface Crumb {
  label: string;
  href?: string;
}

/** Breadcrumbs + the page's single <h1> + one-line description + actions (COMPONENT_SPECIFICATIONS §3–4). */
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
    <div className="mb-5">
      {crumbs?.length ? (
        <nav aria-label="Breadcrumb" className="mb-2">
          <ol className="flex flex-wrap items-center gap-1.5 text-sm text-ink-2">
            {crumbs.map((c, i) => (
              <li key={`${c.label}-${i}`} className="flex items-center gap-1.5">
                {i > 0 ? <span aria-hidden>/</span> : null}
                {c.href && i < crumbs.length - 1 ? (
                  <Link href={c.href} className="hover:text-ink hover:underline">
                    {c.label}
                  </Link>
                ) : (
                  <span
                    aria-current={i === crumbs.length - 1 ? 'page' : undefined}
                    className="text-ink"
                  >
                    {c.label}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
      <div className="flex min-w-0 items-start gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xl font-semibold tracking-[-0.01em]">
            {title}
            {badge}
          </h1>
          {description ? <div className="mt-0.5 text-sm text-ink-2">{description}</div> : null}
        </div>
        {actions ? (
          <div className="ml-auto flex shrink-0 flex-wrap justify-end gap-2">{actions}</div>
        ) : null}
      </div>
    </div>
  );
}
