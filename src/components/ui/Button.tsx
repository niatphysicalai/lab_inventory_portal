import Link from 'next/link';
import { LoaderCircle, type LucideIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-text';
export type ButtonSize = 'md' | 'sm';

const base =
  'inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md border font-medium transition-colors duration-150 disabled:cursor-not-allowed aria-disabled:cursor-not-allowed';
const variants: Record<ButtonVariant, string> = {
  primary:
    'border-accent bg-accent text-white shadow-xs hover:border-accent-hover hover:bg-accent-hover disabled:border-line disabled:bg-subtle disabled:text-ink-disabled disabled:shadow-none',
  secondary:
    'border-line-strong bg-surface text-ink shadow-xs hover:border-brand-navy/40 hover:bg-subtle disabled:border-line disabled:bg-subtle disabled:text-ink-disabled disabled:shadow-none',
  ghost:
    'border-transparent bg-transparent text-ink-2 hover:bg-subtle hover:text-brand-navy disabled:text-ink-disabled',
  danger:
    'border-danger-solid bg-danger-solid text-white shadow-xs hover:brightness-95 disabled:border-line disabled:bg-subtle disabled:text-ink-disabled disabled:shadow-none',
  'danger-text':
    'border-danger-line bg-surface text-danger-fg hover:bg-danger-bg disabled:border-line disabled:bg-subtle disabled:text-ink-disabled',
};
const sizes: Record<ButtonSize, string> = {
  md: 'h-9 px-3.5 text-sm',
  sm: 'h-8 px-2.5 text-sm',
};

export function buttonClass(
  variant: ButtonVariant = 'secondary',
  size: ButtonSize = 'md',
  extra?: string,
) {
  return cn(base, variants[variant], sizes[size], extra);
}

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  children: ReactNode;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  pending = false,
  pendingLabel,
  className,
  children,
  type = 'button',
  disabled,
  ...rest
}: CommonProps & ComponentProps<'button'> & { pending?: boolean; pendingLabel?: string }) {
  return (
    <button
      type={type}
      className={buttonClass(variant, size, className)}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      {...rest}
    >
      {pending ? (
        <LoaderCircle aria-hidden size={15} strokeWidth={1.75} className="animate-spin" />
      ) : Icon ? (
        <Icon aria-hidden size={15} strokeWidth={1.75} />
      ) : null}
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  );
}

export function LinkButton({
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  className,
  children,
  ...rest
}: CommonProps & ComponentProps<typeof Link>) {
  return (
    <Link className={buttonClass(variant, size, className)} {...rest}>
      {Icon ? <Icon aria-hidden size={15} strokeWidth={1.75} /> : null}
      {children}
    </Link>
  );
}

export function IconButton({
  label,
  icon: Icon,
  className,
  ...rest
}: { label: string; icon: LucideIcon } & ComponentProps<'button'>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'grid size-8 cursor-pointer place-items-center rounded-md text-ink-2 transition-colors duration-150 hover:bg-subtle hover:text-brand-navy disabled:cursor-not-allowed disabled:text-ink-disabled disabled:hover:bg-transparent',
        className,
      )}
      {...rest}
    >
      <Icon aria-hidden size={16} strokeWidth={1.75} />
    </button>
  );
}
