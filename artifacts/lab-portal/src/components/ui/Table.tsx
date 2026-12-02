import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

/** Data table primitives (COMPONENT_SPECIFICATIONS §7). Real table semantics; numbers right-aligned. */
export function Table({
  caption,
  children,
  className,
}: {
  caption: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('overflow-x-auto rounded-md border border-line bg-surface', className)}>
      <table className="w-full border-separate border-spacing-0 text-sm">
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

export function Th({
  align = 'left',
  className,
  children,
  ...rest
}: { align?: 'left' | 'right' } & ComponentProps<'th'>) {
  return (
    <th
      scope="col"
      className={cn(
        'h-9 whitespace-nowrap border-b border-line bg-subtle px-3 text-xs font-medium text-ink-2',
        align === 'right' ? 'text-right' : 'text-left',
        className,
      )}
      {...rest}
    >
      {children}
    </th>
  );
}

export function Td({
  align = 'left',
  className,
  children,
  ...rest
}: { align?: 'left' | 'right' } & ComponentProps<'td'>) {
  return (
    <td
      className={cn(
        'h-11 border-b border-line px-3 align-middle group-last/row:border-b-0',
        align === 'right' && 'tabular text-right',
        className,
      )}
      {...rest}
    >
      {children}
    </td>
  );
}

export function Tr({ className, children, ...rest }: ComponentProps<'tr'>) {
  return (
    <tr className={cn('group/row hover:[&>td]:bg-canvas', className)} {...rest}>
      {children}
    </tr>
  );
}

/** Secondary line under a cell's main value. */
export function Sub({ children, mono }: { children: ReactNode; mono?: boolean }) {
  return <span className={cn('block text-xs text-ink-3', mono && 'font-mono')}>{children}</span>;
}
