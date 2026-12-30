import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

/** White card surface used by every Lab Manager panel. */
export const CARD = 'min-w-0 rounded-lg border border-line bg-surface shadow-card';

/** A table that fills a panel: the panel already draws the border and corners. */
export const FLUSH_TABLE =
  'rounded-none! border-0! shadow-none! [&_th]:border-t [&_td:first-child]:pl-5 [&_th:first-child]:pl-5 [&_td:last-child]:pr-5 [&_th:last-child]:pr-5 max-xl:[&_td]:px-3 max-xl:[&_th]:px-3';

/** Narrow widths: tighter cells, wrapping headings and no row icon tiles (size-10), so more columns fit. */
export const COMPACT_TABLE =
  'max-xl:[&_td]:px-3 max-xl:[&_th]:px-3 max-xl:[&_th]:whitespace-normal max-lg:[&_td_.size-10]:hidden';

/** COMPACT_TABLE for lists whose last column is the row's action: it stays in view while the rest scrolls. */
export const ACTION_TABLE = `${COMPACT_TABLE} max-xl:[&_td:last-child]:sticky max-xl:[&_td:last-child]:right-0 max-xl:[&_td:last-child]:border-l max-xl:[&_td:last-child]:bg-surface! max-xl:[&_th:last-child]:sticky max-xl:[&_th:last-child]:right-0`;

/** An EmptyState inside a panel: a soft tile, not a second bordered box. */
export const EMPTY_IN_PANEL =
  'px-5 pb-5 [&>div]:rounded-2xl [&>div]:border-0 [&>div]:bg-[#f4f5f1] [&>div]:py-9';

/** A one-line "nothing here" note inside a panel. */
export const EMPTY_NOTE =
  'mx-5 mb-5 rounded-2xl bg-[#f4f5f1] px-4 py-6 text-center text-sm text-ink-2';

/** Floating bar that keeps the page's main action in reach while the list scrolls. */
export const ACTION_BAR =
  'sticky bottom-3 z-10 mt-5 flex flex-wrap items-center justify-end gap-2 rounded-[28px] border border-line bg-surface p-2 shadow-rail';

export const TEXT_LINK =
  'cursor-pointer font-medium text-accent transition-colors duration-150 hover:text-accent-hover hover:underline';

/** The same bar when it holds only buttons. */
export const BUTTON_BAR =
  'sticky bottom-3 z-10 mt-5 ml-auto flex w-fit items-center gap-2 rounded-full border border-line bg-surface p-2 shadow-rail';

/** Rounded square behind an icon. Pass a signature fill in `className`. */
export function IconTile({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-2xl text-ink [&>svg]:size-[18px]',
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Same contract as ui/Card's Section, with the heading inside the card next to an icon tile. */
export function Panel({
  title,
  description,
  icon: Icon,
  children,
  className,
  flush = false,
  iconClassName = 'bg-sky-soft',
}: {
  title: ReactNode;
  description?: ReactNode;
  icon: LucideIcon;
  children: ReactNode;
  className?: string;
  /** Remove body padding (for tables that fill the card). */
  flush?: boolean;
  /** Signature fill of the icon tile. */
  iconClassName?: string;
}) {
  return (
    <section className={cn(CARD, 'mb-6 overflow-hidden', className)}>
      <div className="flex min-w-0 items-center gap-3.5 px-5 pt-5 pb-4">
        <IconTile className={iconClassName}>
          <Icon strokeWidth={1.75} />
        </IconTile>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-[-0.02em] text-ink">{title}</h2>
          {description ? <p className="mt-0.5 text-sm text-ink-2">{description}</p> : null}
        </div>
      </div>
      <div className={flush ? undefined : 'px-5 pb-5'}>{children}</div>
    </section>
  );
}
