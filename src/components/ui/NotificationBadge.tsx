import { cn } from '@/components/ui/cn';

const toneClass = {
  info: 'border-info-line bg-info-bg text-info-fg',
  warning: 'border-warning-line bg-warning-bg text-warning-fg',
  danger: 'border-danger-line bg-danger-bg text-danger-fg',
  neutral: 'border-neutral-line bg-neutral-bg text-neutral-fg',
} as const;

/**
 * Small count pill for navigation (work waiting for the Central Manager). Hidden at 0.
 * The number is visible; screen readers hear "3 waiting" (or the given `label`).
 */
export function NotificationBadge({
  count,
  tone = 'info',
  label = 'waiting',
  className,
}: {
  count: number;
  tone?: keyof typeof toneClass;
  /** Spoken after the number, e.g. "waiting" or "open". */
  label?: string;
  className?: string;
}) {
  if (!count || count < 0) return null;
  return (
    <span
      className={cn(
        'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full border px-1.5 text-[11px] leading-none font-semibold tabular-nums',
        toneClass[tone],
        className,
      )}
    >
      <span aria-hidden>{count > 99 ? '99+' : count}</span>
      <span className="sr-only">
        {count} {label}
      </span>
    </span>
  );
}
