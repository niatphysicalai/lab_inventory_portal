import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

/** Route-based tabs: every tab has its own URL (COMPONENT_SPECIFICATIONS §12). */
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
    <nav aria-label={label} className="mb-4 flex gap-5 border-b border-line">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === current ? 'page' : undefined}
          className={cn(
            '-mb-px flex items-center gap-1.5 border-b-2 py-2 text-sm font-medium',
            t.key === current
              ? 'border-accent text-ink'
              : 'border-transparent text-ink-2 hover:text-ink',
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
