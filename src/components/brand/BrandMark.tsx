import { cn } from '@/components/ui/cn';

/**
 * Official NxtWave logo image (public/nxtwave-logo.png). SINGLE PLACE TO CONFIGURE IT (D-030 §7).
 * Preserves original logo proportions and colors across Central Manager, Lab Manager, and future roles.
 */
export const BRAND_LOGO_SRC = '/nxtwave-logo.png' as string | null;

const ACCESSIBLE_NAME = 'NxtWave Lab Portal';

/**
 * Shared brand component (D-030). SHARED CONTRACT: every role's shell and the sign-in page render this, so
 * Lab Manager and future Instructor / Student layouts inherit the official NxtWave branding. Props are stable.
 */
export interface BrandMarkProps {
  /** 'full' shows the organisation logo and optional workspace subtitle; 'compact' fits the collapsed rail. */
  variant?: 'full' | 'compact';
  /** Optional second line, e.g. the role's workspace ("Central Manager", "Hyderabad Lab"). Full only. */
  subtitle?: string;
  className?: string;
}

function Logo({ className }: { className: string }) {
  // Decorative: the readable name / sr-only name carries the accessible label.
  if (!BRAND_LOGO_SRC) return null;
  // eslint-disable-next-line @next/next/no-img-element -- static official logo PNG with preserved aspect ratio
  return <img src={BRAND_LOGO_SRC} alt="" width={355} height={179} className={className} />;
}

export function BrandMark({ variant = 'full', subtitle, className }: BrandMarkProps) {
  if (variant === 'compact') {
    return (
      <span
        className={cn(
          'flex w-12 shrink-0 items-center justify-center text-[11px] leading-none font-semibold tracking-tight text-brand-navy',
          className,
        )}
      >
        <span className="sr-only">{ACCESSIBLE_NAME}</span>
        <span aria-hidden>
          {BRAND_LOGO_SRC ? <Logo className="h-5 w-auto max-w-[44px] object-contain" /> : 'NxtWave'}
        </span>
      </span>
    );
  }

  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2.5 leading-tight', className)}>
      <span className="sr-only">
        {ACCESSIBLE_NAME}
        {subtitle ? `, ${subtitle}` : ''}
      </span>
      {BRAND_LOGO_SRC ? (
        <>
          <Logo className="h-7 w-auto shrink-0 object-contain" />
          <span aria-hidden className="min-w-0 border-l border-line pl-2.5">
            <span className="block truncate text-xs leading-tight font-semibold tracking-[-0.01em] text-brand-navy">
              {subtitle ?? 'Lab Portal'}
            </span>
          </span>
        </>
      ) : (
        <span aria-hidden className="flex min-w-0 flex-col">
          <span className="truncate text-base font-semibold tracking-tight text-brand-navy">
            NxtWave <span className="font-normal text-ink-2">Lab Portal</span>
          </span>
          {subtitle ? <span className="truncate text-xs text-ink-3">{subtitle}</span> : null}
        </span>
      )}
    </span>
  );
}
