import { cn } from '@/components/ui/cn';

/**
 * Shared brand component (D-030). SHARED CONTRACT: every role's shell and the sign-in page render this, so
 * future Instructor and Student layouts inherit the same branding. Props are stable; the owner (Agent 1) may
 * restyle it.
 *
 * The official NxtWave logo is not in public/ yet (product owner: "leave the logo for now"), so this shows the
 * organisation name as text only. When the asset is added, render it here with its original aspect ratio.
 */
export interface BrandMarkProps {
  /** 'full' shows the product name next to the organisation name; 'compact' fits a collapsed sidebar. */
  variant?: 'full' | 'compact';
  /** Optional second line, e.g. the role's workspace ("Central Manager", "Hyderabad Lab"). */
  subtitle?: string;
  className?: string;
}

export function BrandMark({ variant = 'full', subtitle, className }: BrandMarkProps) {
  if (variant === 'compact')
    return (
      <span
        className={cn('text-xs font-semibold tracking-tight text-ink', className)}
        aria-label="NxtWave Lab Portal"
      >
        NxtWave
      </span>
    );
  return (
    <span className={cn('flex min-w-0 flex-col leading-tight', className)}>
      <span className="truncate text-base font-semibold tracking-tight text-ink">
        NxtWave <span className="font-normal text-ink-2">Lab Portal</span>
      </span>
      {subtitle ? <span className="truncate text-xs text-ink-3">{subtitle}</span> : null}
    </span>
  );
}
