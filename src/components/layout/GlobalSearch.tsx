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
 * "Find an item" combobox (COMPONENT_SPECIFICATIONS §2). Results already show status and responsible
 * person, so an item's holder is found without leaving the page (FR-19 three-click rule).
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
    <div className={cn('relative', className)}>
      <Search
        aria-hidden
        size={16}
        strokeWidth={1.5}
        className="pointer-events-none absolute top-[9px] left-2.5 text-ink-3"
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
        className={cn(inputClass, 'pl-8', shortcut && 'pr-8')}
      />
      {shortcut ? (
        <kbd
          aria-hidden
          className="absolute top-2 right-2 rounded-[3px] border border-line bg-surface px-1 font-mono text-[11px] text-ink-3"
        >
          /
        </kbd>
      ) : null}
      {open ? (
        <div className="absolute top-10 right-0 left-0 z-30 max-h-[360px] overflow-y-auto rounded-md border border-line bg-surface shadow-overlay">
          {pending ? <p className="px-3 py-2 text-sm text-ink-2">Searching…</p> : null}
          <ul id={listId} role="listbox" aria-label="Items found">
            {results.length === 0 && !pending ? (
              <li className="px-3 py-4 text-center text-sm text-ink-2">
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
                    'grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 border-b border-line px-3 py-2 text-sm',
                    i === active ? 'bg-subtle' : 'hover:bg-subtle',
                  )}
                >
                  <span>
                    <span className="font-medium">{r.name}</span>{' '}
                    {r.serialOrTag ? (
                      <span className="font-mono text-xs text-ink-2">{r.serialOrTag}</span>
                    ) : null}
                  </span>
                  <StatusBadge status={r.status} quantity={r.quantity} />
                  <span className="col-span-2 text-xs text-ink-2">
                    Responsible: {r.responsible.name} · {r.lab?.name ?? 'Central store'}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href={`/cm/stock?q=${encodeURIComponent(q.trim())}`}
            onClick={() => setResults(null)}
            className="block px-3 py-2 text-xs text-accent hover:underline"
          >
            See all results in Stock
          </Link>
        </div>
      ) : null}
    </div>
  );
}
