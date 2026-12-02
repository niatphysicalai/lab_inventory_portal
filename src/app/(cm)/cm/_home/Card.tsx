import Link from 'next/link';
import type { ReactNode } from 'react';
import { Badge, type Tone } from '@/components/ui/Badge';
import { cn } from '@/components/ui/cn';
import { formatCount } from '@/client/format';

/** A dashboard panel: title, optional count, content sized by what it holds, and one "view all" link. */
export function Card({
  id,
  title,
  count,
  tone = 'neutral',
  action,
  className,
  children,
}: {
  id: string;
  title: string;
  count?: number;
  tone?: Tone;
  action?: { href: string; label: string };
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn('flex min-w-0 flex-col rounded-md border border-line bg-surface', className)}
    >
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
        <h2 id={id} className="flex items-center gap-2 text-base font-semibold">
          {title}
          {count !== undefined ? (
            <Badge tone={count > 0 ? tone : 'neutral'}>{formatCount(count)}</Badge>
          ) : null}
        </h2>
        {action ? (
          <Link href={action.href} className="text-sm text-accent hover:underline">
            {action.label}
          </Link>
        ) : null}
      </header>
      <div className="min-w-0 flex-1">{children}</div>
    </section>
  );
}

export function CardEmpty({ children }: { children: ReactNode }) {
  return <p className="px-4 py-5 text-sm text-ink-2">{children}</p>;
}

export function ageLabel(days: number): string {
  return days === 0 ? 'Today' : days === 1 ? '1 day' : `${days} days`;
}
