import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

/** Plain bordered surface. No shadow: the border carries the edge (design system: restrained). */
export function Card({ className, ...rest }: ComponentProps<'div'>) {
  return (
    <div className={cn('min-w-0 rounded-md border border-line bg-surface', className)} {...rest} />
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
      <div className="mb-2 flex items-end gap-3">
        <div className="min-w-0">
          <H className="text-lg font-semibold">{title}</H>
          {description ? <p className="text-sm text-ink-2">{description}</p> : null}
        </div>
        {actions ? <div className="ml-auto flex shrink-0 gap-2">{actions}</div> : null}
      </div>
      <Card className={flush ? undefined : 'p-4'}>{children}</Card>
    </section>
  );
}
