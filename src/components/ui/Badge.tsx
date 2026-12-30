import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

export type Tone = 'neutral' | 'success' | 'info' | 'warning' | 'reserved' | 'danger';

export const toneClass: Record<Tone, string> = {
  neutral: 'border-neutral-line bg-neutral-bg text-ink-2',
  success: 'border-success-line bg-success-bg text-success-fg',
  info: 'border-info-line bg-info-bg text-info-fg',
  warning: 'border-warning-line bg-warning-bg text-warning-fg',
  reserved: 'border-reserved-line bg-reserved-bg text-reserved-fg',
  danger: 'border-danger-line bg-danger-bg text-danger-fg',
};

/** Status pill: optional semantic icon + text. Colour is never the only signal (WCAG AA). */
export function Badge({
  tone = 'neutral',
  icon: Icon,
  children,
  className,
}: {
  tone?: Tone;
  icon?: LucideIcon;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold tracking-normal whitespace-nowrap',
        toneClass[tone],
        className,
      )}
    >
      {Icon ? <Icon aria-hidden="true" size={12} strokeWidth={2.2} className="shrink-0" /> : null}
      {children}
    </span>
  );
}
