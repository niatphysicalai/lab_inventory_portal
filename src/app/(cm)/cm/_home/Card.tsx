import { ChevronRight, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Badge, type Tone } from '@/components/ui/Badge';
import { cn } from '@/components/ui/cn';
import { formatCount } from '@/client/format';

/** A dashboard panel: title, optional count or metadata, content sized by what it holds, and optional header link. */
export function Card({
  id,
  title,
  icon: Icon,
  count,
  tone = 'neutral',
  meta,
  action,
  className,
  children,
}: {
  id: string;
  title: string;
  icon?: LucideIcon;
  count?: number;
  tone?: Tone;
  meta?: ReactNode;
  action?: { href: string; label: string };
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn(
        'flex min-w-0 flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-card',
        className,
      )}
    >
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-line px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          {Icon ? (
            <Icon
              aria-hidden="true"
              size={16}
              strokeWidth={1.75}
              className="shrink-0 text-brand-navy/80"
            />
          ) : null}
          <h2
            id={id}
            className="flex min-w-0 items-center gap-2 text-base font-semibold tracking-[-0.01em] text-ink"
          >
            <span className="truncate">{title}</span>
            {count !== undefined ? (
              <Badge tone={count > 0 ? tone : 'neutral'} className="tabular shrink-0">
                {formatCount(count)}
              </Badge>
            ) : null}
          </h2>
        </div>
        {action ? (
          <Link
            href={action.href}
            className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 text-xs font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline"
          >
            <span>{action.label}</span>
            <ChevronRight aria-hidden="true" size={14} strokeWidth={1.75} />
          </Link>
        ) : meta ? (
          <div className="shrink-0 text-xs text-ink-3">{meta}</div>
        ) : null}
      </header>
      <div className="min-w-0 flex-1">{children}</div>
    </section>
  );
}

export function CardEmpty({ children }: { children: ReactNode }) {
  return <p className="px-4 py-4 text-sm text-ink-3">{children}</p>;
}

export function ageLabel(days: number): string {
  return days === 0 ? 'Today' : days === 1 ? '1 day' : `${days} days`;
}
