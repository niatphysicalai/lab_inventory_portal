'use client';

import { Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import type { StockRow } from '@/contracts';
import { searchItems } from '@/data-access/client';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { inputClass } from '@/components/ui/Field';
import { cn } from '@/components/ui/cn';

/**
 * "Find an item" combobox. Results show status and responsible person directly,
 * supporting rapid item lookups from any Central Manager screen.
 */
export function GlobalSearch({
  id = 'global-search',
  placeholder = 'Find an item by name or serial number',
  shortcut = true,
  className = 'w-[360px]',
}: {
  id?: string;
  placeholder?: string;
  shortcut?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const listId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<StockRow[] | null>(null);
  const [active, setActive] = useState(-1);
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!shortcut) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.key === '/' && !target.closest('input, textarea, select, [contenteditable]')) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shortcut]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) {
        setResults(null);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const search = (value: string) => {
    setQ(value);
    setActive(-1);
    if (timer.current) clearTimeout(timer.current);
    if (value.trim().length < 2) {
      setResults(null);
      return;
    }
    timer.current = setTimeout(
      () => startTransition(async () => setResults(await searchItems(value))),
      250,
    );
  };

  const open = results !== null && q.trim().length >= 2;
  return (
    <div ref={wrapperRef} className={cn('relative', className)}>
      <Search
        aria-hidden
        size={16}
        strokeWidth={1.75}
        className="pointer-events-none absolute top-[10px] left-3 text-ink-3"
      />
      <input
        ref={input}
        id={id}
        type="search"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        aria-label="Find an item by name or serial number"
        placeholder={placeholder}
        autoComplete="off"
        value={q}
        onChange={(e) => search(e.target.value)}
        onKeyDown={(e) => {
          if (!results?.length) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(results.length - 1, a + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          } else if (e.key === 'Enter' && active >= 0) {
            e.preventDefault();
            router.push(`/cm/items/${(results[active] as StockRow).itemId}`);
            setResults(null);
          } else if (e.key === 'Escape') {
            setResults(null);
          }
        }}
        className={cn(inputClass, 'bg-canvas pl-9 focus:bg-surface', shortcut && 'pr-9')}
      />
      {shortcut ? (
        <kbd
          aria-hidden
          className="pointer-events-none absolute top-[7px] right-2.5 rounded-sm border border-line bg-surface px-1.5 py-0.5 font-mono text-[11px] leading-none text-ink-3"
        >
          /
        </kbd>
      ) : null}
      {open ? (
        <div className="absolute top-11 right-0 left-0 z-30 max-h-[380px] overflow-y-auto rounded-lg border border-line bg-surface shadow-overlay">
          {pending ? <p className="px-3.5 py-2.5 text-sm text-ink-2">Searching…</p> : null}
          <ul id={listId} role="listbox" aria-label="Items found">
            {results.length === 0 && !pending ? (
              <li className="px-3.5 py-5 text-center text-sm text-ink-2">
                No items match “{q.trim()}”.
              </li>
            ) : null}
            {results.map((r, i) => (
              <li
                key={r.allocationId}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
              >
                <Link
                  href={`/cm/items/${r.itemId}`}
                  onClick={() => setResults(null)}
                  className={cn(
                    'grid cursor-pointer grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 border-b border-line px-3.5 py-2.5 text-sm transition-colors duration-150',
                    i === active ? 'bg-accent-subtle/60' : 'hover:bg-brand-surface',
                  )}
                >
                  <span className="min-w-0 truncate">
                    <span className="font-medium text-ink">{r.name}</span>{' '}
                    {r.serialOrTag ? (
                      <span className="font-mono text-xs text-ink-3">{r.serialOrTag}</span>
                    ) : null}
                  </span>
                  <StatusBadge status={r.status} quantity={r.quantity} />
                  <span className="col-span-2 truncate text-xs text-ink-2">
                    Responsible: {r.responsible.name} · {r.lab?.name ?? 'Central Store'}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href={`/cm/stock?q=${encodeURIComponent(q.trim())}`}
            onClick={() => setResults(null)}
            className="block bg-subtle/60 px-3.5 py-2.5 text-xs font-medium text-accent transition-colors hover:bg-accent-subtle hover:text-accent-hover"
          >
            See all results in Stock →
          </Link>
        </div>
      ) : null}
    </div>
  );
}
