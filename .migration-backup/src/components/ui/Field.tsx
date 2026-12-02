import { FieldError } from '@/components/ui/FieldError';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

/** Control styling without a width, for inline controls (filters, quantities). */
export const controlClass =
  'h-[34px] rounded-sm border border-line-strong bg-surface px-2.5 text-base text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent read-only:bg-subtle read-only:text-ink-2 disabled:bg-subtle disabled:text-ink-disabled aria-invalid:border-danger-fg';

/** Full-width form control. */
export const inputClass = `${controlClass} w-full`;

/**
 * Labelled form field (COMPONENT_SPECIFICATIONS §6): visible label, optional marker, help text,
 * and an error that replaces the help text. Ids wire `aria-describedby` for the control.
 */
export function Field({
  id,
  label,
  optional,
  help,
  error,
  children,
  className,
}: {
  id: string;
  label: ReactNode;
  optional?: boolean;
  help?: ReactNode;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mb-4 flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        {optional ? <span className="font-normal text-ink-3"> Optional</span> : null}
      </label>
      {children}
      {error ? (
        <FieldError id={id}>{error}</FieldError>
      ) : help ? (
        <p id={`${id}-help`} className="text-sm text-ink-3">
          {help}
        </p>
      ) : null}
    </div>
  );
}

/** Props that link a control to its Field's help or error text. */
export function describedBy(id: string, error?: string, help?: boolean) {
  return {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-error` : help ? `${id}-help` : undefined,
  } as const;
}

export function TextInput({ className, ...rest }: ComponentProps<'input'>) {
  return <input className={cn(inputClass, className)} {...rest} />;
}

export function Select({ className, children, ...rest }: ComponentProps<'select'>) {
  return (
    <select className={cn(inputClass, 'pr-8', className)} {...rest}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...rest }: ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(inputClass, 'h-auto min-h-[72px] resize-y py-2', className)}
      {...rest}
    />
  );
}

export function QuantityInput({ className, ...rest }: ComponentProps<'input'>) {
  return (
    <input
      type="number"
      inputMode="numeric"
      step={1}
      className={cn(controlClass, 'tabular w-[88px] text-right', className)}
      {...rest}
    />
  );
}
