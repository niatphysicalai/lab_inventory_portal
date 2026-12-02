import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

/** Data table primitives (COMPONENT_SPECIFICATIONS §7). Real table semantics; numbers right-aligned. */
export function Table({
  caption,
  children,
  className,
  stickyHeader = false,
  fixed = false,
}: {
  caption: string;
  children: ReactNode;
  className?: string;
  /** Keep the header row visible while the table body scrolls inside its own box. */
  stickyHeader?: boolean;
  /** table-layout: fixed. Column widths then come from the header cells (use with `w-*` classes on Th). */
  fixed?: boolean;
}) {
  return (
    <div
      className={cn(
        // The wrapper scrolls sideways only when a table truly cannot fit; the page never does.
        // relative: keeps absolutely positioned children (sr-only labels) inside the scroll container.
        'relative max-w-full min-w-0 overflow-x-auto rounded-md border border-line bg-surface',
        stickyHeader && 'max-h-[calc(100dvh-240px)] overflow-y-auto',
        className,
      )}
    >
      <table
        data-sticky={stickyHeader || undefined}
        className={cn(
          'group/table w-full border-separate border-spacing-0 text-sm',
          fixed && 'table-fixed',
        )}
      >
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
        'h-9 whitespace-nowrap border-b border-line bg-subtle px-3 text-xs font-medium text-ink-2 group-data-[sticky]/table:sticky group-data-[sticky]/table:top-0 group-data-[sticky]/table:z-[1]',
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
  truncate = false,
  className,
  children,
  ...rest
}: {
  align?: 'left' | 'right';
  /** One line with an ellipsis (set a width on the column; add a title for the full text). */
  truncate?: boolean;
} & ComponentProps<'td'>) {
  return (
    <td
      className={cn(
        'h-11 border-b border-line px-3 py-1.5 align-middle group-last/row:border-b-0',
        align === 'right' && 'tabular text-right',
        truncate && 'max-w-0 truncate',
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
