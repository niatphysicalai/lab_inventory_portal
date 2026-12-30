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
    <nav
      aria-label={label}
      className="mb-5 flex w-fit max-w-full flex-wrap gap-1 rounded-[24px] border border-line bg-neutral-bg p-1"
    >
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === current ? 'page' : undefined}
          className={cn(
            'flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium transition-colors duration-150',
            t.key === current
              ? 'bg-[#3c3c39] font-semibold text-white'
              : 'text-ink-2 hover:bg-black/[0.05] hover:text-ink',
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
