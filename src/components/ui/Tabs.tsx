import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

/** Route-based tabs: every tab has its own URL. */
export function Tabs({
  tabs,
  current,
  label = 'Sections',
}: {
  tabs: { key: string; label: ReactNode; href: string }[];
  current: string;
  label?: string;
}) {
  return (
    <nav aria-label={label} className="mb-4 flex flex-wrap gap-6 border-b border-line">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === current ? 'page' : undefined}
          className={cn(
            '-mb-px flex cursor-pointer items-center gap-1.5 border-b-2 py-2.5 text-sm font-medium transition-colors duration-150',
            t.key === current
              ? 'border-accent-bright font-semibold text-brand-navy'
              : 'border-transparent text-ink-2 hover:border-line-strong hover:text-brand-navy',
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
