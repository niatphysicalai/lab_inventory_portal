import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** Icon + title + concise guidance + optional action. Restrained enterprise style without illustrations. */
export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-line bg-surface px-6 py-10 text-center text-sm text-ink-2 shadow-card">
      <span className="mx-auto grid size-10 place-items-center rounded-md bg-brand-surface text-accent">
        <Icon aria-hidden size={20} strokeWidth={1.75} />
      </span>
      <p className="mt-3 text-base font-semibold text-brand-navy">{title}</p>
      {children ? <div className="mx-auto mt-1 max-w-md text-sm text-ink-2">{children}</div> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}
