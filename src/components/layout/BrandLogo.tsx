import { cn } from '@/components/ui/cn';

/**
 * Official NxtWave brand mark using the supplied company logo (public/nxtwave-logo.png).
 * Never stretches, recolors or substitutes the asset.
 */
export function BrandLogo({
  variant = 'full',
  subtitle,
  className,
}: {
  /** 'full' shows logo + optional portal label; 'compact' fits the collapsed navigation rail. */
  variant?: 'full' | 'compact';
  subtitle?: string;
  className?: string;
}) {
  if (variant === 'compact') {
    return (
      <span
        className={cn('inline-flex items-center justify-center', className)}
        title="NxtWave Robotics Lab Portal"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- static official logo PNG with preserved aspect ratio */}
        <img
          src="/images/brand/nxtwave-logo.webp"
          alt="NxtWave"
          width={355}
          height={179}
          className="h-5 w-auto max-w-[44px] object-contain"
        />
      </span>
    );
  }

  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2.5', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static official logo PNG with preserved aspect ratio */}
      <img
        src="/images/brand/nxtwave-logo.webp"
        alt="NxtWave"
        width={355}
        height={179}
        className={cn('w-auto shrink-0 object-contain', subtitle ? 'h-7' : 'h-8')}
      />
      {subtitle ? (
        <span className="min-w-0 border-l border-line pl-2.5">
          <span className="block truncate text-xs leading-tight font-semibold tracking-[-0.01em] text-brand-navy">
            {subtitle}
          </span>
        </span>
      ) : null}
    </span>
  );
}
