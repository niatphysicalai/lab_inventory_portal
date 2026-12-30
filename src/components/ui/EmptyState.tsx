import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

/** Optional icon + title + concise guidance + optional action. Restrained enterprise style without illustrations. */
export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-lg border border-dashed border-line-strong bg-surface px-6 py-12 text-center text-sm text-ink-2',
        className,
      )}
    >
      {Icon ? (
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-sky text-ink">
          <Icon aria-hidden size={24} strokeWidth={1.75} />
        </span>
      ) : null}
      <p className={cn('text-base font-semibold text-brand-navy', Icon && 'mt-3')}>{title}</p>
      {children ? <div className="mx-auto mt-1 max-w-md text-sm text-ink-2">{children}</div> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}
