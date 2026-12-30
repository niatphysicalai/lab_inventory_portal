import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

/** Clean bordered operational surface with restrained elevation. */
export function Card({ className, ...rest }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('min-w-0 rounded-lg border border-line bg-surface shadow-card', className)}
      {...rest}
    />
  );
}

/** A titled section inside a page: heading row (title, optional description and actions) and a body. */
export function Section({
  title,
  description,
  actions,
  children,
  className,
  headingLevel = 2,
  flush = false,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  headingLevel?: 2 | 3;
  /** Remove body padding (for tables that fill the card). */
  flush?: boolean;
}) {
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <section className={cn('mb-6 min-w-0', className)}>
      <div className="mb-2.5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <H className="text-lg font-semibold tracking-[-0.01em] text-brand-navy">{title}</H>
          {description ? <p className="mt-0.5 text-sm text-ink-2">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
      </div>
      <Card className={flush ? 'overflow-hidden' : 'p-5 sm:p-6'}>{children}</Card>
    </section>
  );
}
