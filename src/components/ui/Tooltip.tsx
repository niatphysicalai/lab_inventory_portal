import type { ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

/**
 * Simple CSS tooltip: shows on hover and on keyboard focus inside its trigger. Short text only; never put
 * information needed to finish a task here. Set `focusable` when wrapping plain text (such as a truncated
 * value) so keyboard users can reach it.
 */
export function Tooltip({
  text,
  children,
  focusable = false,
  className,
  side = 'top',
}: {
  text: string;
  children: ReactNode;
  focusable?: boolean;
  className?: string;
  side?: 'top' | 'bottom';
}) {
  return (
    <span
      className={cn('group/tip relative inline-flex max-w-full min-w-0', className)}
      tabIndex={focusable ? 0 : undefined}
    >
      {children}
      <span
        role="tooltip"
        className={cn(
          'pointer-events-none absolute left-0 z-50 hidden w-max max-w-[320px] rounded-sm bg-ink px-2 py-1 text-xs whitespace-pre-line text-white group-focus-within/tip:block group-hover/tip:block',
          side === 'top' ? 'bottom-full mb-1' : 'top-full mt-1',
        )}
      >
        {text}
      </span>
    </span>
  );
}
