import { cn } from '@/components/ui/cn';

/**
 * The official NxtWave logo image, once the asset exists. SINGLE PLACE TO ADD IT (D-030 §7).
 * The product owner said "leave the logo for now", so this is null and the brand shows the name as text.
 * When the file is added to public/, set this to its path (for example '/brand/nxtwave-logo.svg'); both
 * variants then render it with its original aspect ratio and the text stays as the accessible name.
 * Do not draw, download or approximate a logo.
 */
export const BRAND_LOGO_SRC = null as string | null;

const ACCESSIBLE_NAME = 'NxtWave Lab Portal';

/**
 * Shared brand component (D-030). SHARED CONTRACT: every role's shell and the sign-in page render this, so
 * future Instructor and Student layouts inherit the same branding. Props are stable.
 */
export interface BrandMarkProps {
  /** 'full' shows the organisation and product name; 'compact' fits the collapsed 56px sidebar rail. */
  variant?: 'full' | 'compact';
  /** Optional second line, e.g. the role's workspace ("Central Manager", "Hyderabad Lab"). Full only. */
  subtitle?: string;
  className?: string;
}

function Logo({ className }: { className: string }) {
  // Decorative: the readable name next to it (or the sr-only name) carries the meaning.
  // eslint-disable-next-line @next/next/no-img-element
  return BRAND_LOGO_SRC ? <img src={BRAND_LOGO_SRC} alt="" className={className} /> : null;
}

export function BrandMark({ variant = 'full', subtitle, className }: BrandMarkProps) {
  if (variant === 'compact')
    // Fixed width equal to the rail's content box so toggling the sidebar never shifts the header.
    return (
      <span
        className={cn(
          'flex w-12 shrink-0 items-center justify-center text-[11px] leading-none font-semibold tracking-tight text-ink',
          className,
        )}
      >
        <span className="sr-only">{ACCESSIBLE_NAME}</span>
        <span aria-hidden>
          {BRAND_LOGO_SRC ? <Logo className="h-5 w-auto max-w-full" /> : 'NxtWave'}
        </span>
      </span>
    );
  return (
    <span className={cn('flex min-w-0 flex-col leading-tight', className)}>
      <span className="sr-only">{ACCESSIBLE_NAME}</span>
      <span aria-hidden className="flex min-w-0 items-center gap-2">
        <Logo className="h-5 w-auto shrink-0" />
        <span className="truncate text-base font-semibold tracking-tight text-ink">
          NxtWave <span className="font-normal text-ink-2">Lab Portal</span>
        </span>
      </span>
      {subtitle ? <span className="truncate text-xs text-ink-3">{subtitle}</span> : null}
    </span>
  );
}
