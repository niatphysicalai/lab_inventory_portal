import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

type BannerTone = 'danger' | 'warning' | 'info' | 'success';

const tones: Record<BannerTone, { box: string; icon: string; Icon: typeof Info }> = {
  danger: {
    box: 'border-danger-line/60 bg-danger-bg',
    icon: 'text-danger-fg',
    Icon: CircleAlert,
  },
  warning: {
    box: 'border-warning-line/70 bg-warning-bg',
    icon: 'text-warning-fg',
    Icon: TriangleAlert,
  },
  info: {
    box: 'border-accent-line bg-accent-subtle',
    icon: 'text-accent',
    Icon: Info,
  },
  success: {
    box: 'border-success-line bg-success-bg',
    icon: 'text-success-fg',
    Icon: CircleCheck,
  },
};

export function Banner({
  tone,
  title,
  children,
  actions,
  className,
}: {
  tone: BannerTone;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  const t = tones[tone];
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex gap-3 rounded-lg border px-5 py-4 text-sm text-ink', t.box, className)}
    >
      <t.Icon aria-hidden size={17} strokeWidth={1.75} className={cn('mt-0.5 shrink-0', t.icon)} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-ink">{title}</p>
        {children ? <div className="mt-0.5 text-ink-2">{children}</div> : null}
        {actions ? <div className="mt-2.5 flex flex-wrap gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}
