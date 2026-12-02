import type { ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

export type Tone = 'neutral' | 'success' | 'info' | 'warning' | 'reserved' | 'danger';

export const toneClass: Record<Tone, string> = {
  neutral: 'border-neutral-line bg-neutral-bg text-neutral-fg',
  success: 'border-success-line bg-success-bg text-success-fg',
  info: 'border-info-line bg-info-bg text-info-fg',
  warning: 'border-warning-line bg-warning-bg text-warning-fg',
  reserved: 'border-reserved-line bg-reserved-bg text-reserved-fg',
  danger: 'border-danger-line bg-danger-bg text-danger-fg',
};

/** Badge: marker (decorative) + text. Colour is never the only signal (ACCESSIBILITY §2). */
export function Badge({
  tone = 'neutral',
  marker,
  children,
  className,
}: {
  tone?: Tone;
  marker?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-sm border px-1.5 text-xs font-medium',
        toneClass[tone],
        className,
      )}
    >
      {marker ? (
        <span aria-hidden className="text-[11px] leading-none">
          {marker}
        </span>
      ) : null}
      {children}
    </span>
  );
}
