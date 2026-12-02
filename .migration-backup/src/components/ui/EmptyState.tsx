import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** Icon + title + one sentence + optional action. No illustrations (COMPONENT_SPECIFICATIONS §20). */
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
    <div className="rounded-md border border-line bg-surface px-6 py-10 text-center text-sm text-ink-2">
      <Icon aria-hidden size={20} strokeWidth={1.5} className="mx-auto text-ink-3" />
      <p className="mt-2 text-base font-medium text-ink">{title}</p>
      {children ? <div className="mt-0.5">{children}</div> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}
