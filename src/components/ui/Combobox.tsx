'use client';

import { Check, ChevronDown, Search } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { cn } from '@/components/ui/cn';

/**
 * Shared select / searchable combobox (CM refinement, D-029). SHARED CONTRACT: page agents use these props;
 * the design-system owner may restyle it but must keep the props stable.
 *
 * - Button-triggered listbox (WAI-ARIA "select-only combobox" when `searchable` is false; a filter box inside the
 *   popup when true). Keyboard: ArrowUp/Down, Home/End, Enter/Space selects, Escape closes, type to filter.
 * - The popup opens upward when there is not enough room below (viewport-aware) and is never clipped by a
 *   parent with `overflow: hidden` because it is `position: fixed` relative to the trigger.
 */
export interface ComboboxOption {
  value: string;
  label: string;
  /** Secondary line, e.g. college name or available quantity. */
  hint?: string;
  disabled?: boolean;
}

export interface ComboboxProps {
  id?: string;
  /** Accessible name when there is no visible <label htmlFor>. */
  ariaLabel?: string;
  options: readonly ComboboxOption[];
  value: string | null;
  onChange: (value: string) => void;
  placeholder?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  /** Extra classes for the trigger (width etc.). Default width: full. */
  className?: string;
  'aria-describedby'?: string;
}

export function Combobox({
  id,
  ariaLabel,
  options,
  value,
  onChange,
  placeholder = 'Choose…',
  searchable = false,
  searchPlaceholder = 'Search',
  disabled,
  invalid,
  className,
  'aria-describedby': describedBy,
}: ComboboxProps) {
  const autoId = useId();
  const triggerId = id ?? `cb-${autoId}`;
  const listId = `${triggerId}-list`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number }>({
    left: 0,
    width: 0,
  });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected = options.find((o) => o.value === value) ?? null;
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) => o.label.toLowerCase().includes(q) || (o.hint ?? '').toLowerCase().includes(q),
    );
  }, [options, query]);

  function place() {
    const r = triggerRef.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom;
    const want = 320;
    const width = Math.max(r.width, 200);
    const left = Math.min(r.left, Math.max(8, window.innerWidth - width - 8));
    setPos(
      below < want && r.top > below
        ? { left, width, bottom: window.innerHeight - r.top + 4 }
        : { left, width, top: r.bottom + 4 },
    );
  }

  function openPopup() {
    if (disabled) return;
    place();
    setQuery('');
    const idx = Math.max(
      0,
      options.findIndex((o) => o.value === value),
    );
    setActive(idx);
    setOpen(true);
  }

  function close(focusTrigger = true) {
    setOpen(false);
    if (focusTrigger) triggerRef.current?.focus();
  }

  function choose(o: ComboboxOption | undefined) {
    if (!o || o.disabled) return;
    onChange(o.value);
    close();
  }

  useEffect(() => {
    if (!open) return;
    if (searchable) searchRef.current?.focus();
    else popupRef.current?.focus();
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!popupRef.current?.contains(t) && !triggerRef.current?.contains(t)) close(false);
    };
    const onMove = () => place();
    document.addEventListener('mousedown', onDown);
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
    };
  }, [open, searchable]);

  useEffect(() => {
    if (!open) return;
    document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open, listId]);

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(filtered.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActive(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActive(filtered.length - 1);
    } else if (e.key === 'Enter' || (e.key === ' ' && !searchable)) {
      e.preventDefault();
      choose(filtered[active]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'Tab') {
      close(false);
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => (open ? close() : openPopup())}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            openPopup();
          }
        }}
        className={cn(
          'inline-flex h-[34px] max-w-full min-w-0 items-center justify-between gap-2 rounded-sm border border-line-strong bg-surface px-2.5 text-left text-base text-ink',
          'focus:border-accent focus:ring-2 focus:ring-accent focus:outline-none disabled:bg-subtle disabled:text-ink-disabled',
          // Full width by default; a width class from the caller wins (both would otherwise conflict).
          !/(^|\s)w-/.test(className ?? '') && 'w-full',
          invalid && 'border-danger-fg',
          className,
        )}
      >
        <span className={cn('min-w-0 truncate', !selected && 'text-ink-3')}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-ink-3" />
      </button>
      {open ? (
        <div
          ref={popupRef}
          tabIndex={-1}
          onKeyDown={onKey}
          style={{
            position: 'fixed',
            left: pos.left,
            width: pos.width,
            top: pos.top,
            bottom: pos.bottom,
          }}
          className="z-[80] flex max-h-80 flex-col overflow-hidden rounded-md border border-line bg-surface shadow-overlay focus:outline-none"
        >
          {searchable ? (
            <div className="flex items-center gap-2 border-b border-line px-2.5">
              <Search aria-hidden className="size-4 shrink-0 text-ink-3" />
              <input
                ref={searchRef}
                type="text"
                role="searchbox"
                aria-label={searchPlaceholder}
                aria-controls={listId}
                aria-activedescendant={filtered[active] ? `${listId}-${active}` : undefined}
                placeholder={searchPlaceholder}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                className="h-9 w-full min-w-0 bg-transparent text-base text-ink placeholder:text-ink-3 focus:outline-none"
              />
            </div>
          ) : null}
          <ul
            id={listId}
            role="listbox"
            aria-labelledby={triggerId}
            aria-activedescendant={
              !searchable && filtered[active] ? `${listId}-${active}` : undefined
            }
            className="overflow-y-auto py-1"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-2 text-sm text-ink-3">No matches</li>
            ) : (
              filtered.map((o, i) => {
                const isSel = o.value === value;
                return (
                  <li
                    key={o.value}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={isSel}
                    aria-disabled={o.disabled || undefined}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(o)}
                    className={cn(
                      'flex min-h-9 cursor-pointer items-center gap-2 px-3 py-1.5 text-base',
                      i === active && 'bg-subtle',
                      o.disabled && 'cursor-not-allowed text-ink-disabled',
                    )}
                  >
                    <Check
                      aria-hidden
                      className={cn('size-4 shrink-0 text-accent', !isSel && 'invisible')}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{o.label}</span>
                      {o.hint ? (
                        <span className="block truncate text-xs text-ink-3">{o.hint}</span>
                      ) : null}
                    </span>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </>
  );
}
