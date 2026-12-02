'use client';

import { Search } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { Combobox } from '@/components/ui/Combobox';
import { controlClass, inputClass } from '@/components/ui/Field';
import { cn } from '@/components/ui/cn';

/** Writes filter changes to the URL (shareable, survives back navigation) and resets to page 1. */
function useParamUpdater() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const update = (key: string, value: string | null) => {
    const next = new URLSearchParams(params.toString());
    next.delete('page');
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };
  return { update, params, pending };
}

export function Toolbar({ children, count }: { children: ReactNode; count?: ReactNode }) {
  return (
    <div className="mb-3 flex min-w-0 flex-wrap items-center gap-2">
      {children}
      {count !== undefined ? (
        <span aria-live="polite" className="ml-auto text-sm text-ink-2">
          {count}
        </span>
      ) : null}
    </div>
  );
}

/** Debounced list search (300 ms) bound to a URL param (COMPONENT_SPECIFICATIONS §9). */
export function SearchField({
  label,
  placeholder,
  param = 'q',
  className,
}: {
  label: string;
  placeholder: string;
  param?: string;
  className?: string;
}) {
  const { update, params, pending } = useParamUpdater();
  const [value, setValue] = useState(params.get(param) ?? '');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return (
    <div className={cn('relative w-[280px]', className)}>
      <Search
        aria-hidden
        size={16}
        strokeWidth={1.5}
        className="pointer-events-none absolute top-[9px] left-2.5 text-ink-3"
      />
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        aria-busy={pending || undefined}
        onChange={(e) => {
          const v = e.target.value;
          setValue(v);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => update(param, v.trim() || null), 300);
        }}
        className={cn(inputClass, 'pl-8')}
      />
    </div>
  );
}

/** A labelled select filter showing its current value ("Lab: All"). */
export function FilterSelect({
  label,
  param,
  options,
  allLabel = 'All',
}: {
  label: string;
  param: string;
  options: { value: string; label: string }[];
  allLabel?: string;
}) {
  const { update, params } = useParamUpdater();
  const current = params.get(param) ?? '';
  return (
    <Combobox
      ariaLabel={label}
      value={current}
      onChange={(v) => update(param, v || null)}
      searchable={options.length > 8}
      searchPlaceholder={`Search ${label.toLowerCase()}`}
      options={[
        { value: '', label: `${label}: ${allLabel}` },
        ...options.map((o) => ({ value: o.value, label: `${label}: ${o.label}` })),
      ]}
      className="w-auto max-w-[260px] min-w-[150px]"
    />
  );
}

export function DateFilter({ label, param }: { label: string; param: string }) {
  const { update, params } = useParamUpdater();
  return (
    <input
      type="date"
      aria-label={label}
      value={params.get(param) ?? ''}
      onChange={(e) => update(param, e.target.value || null)}
      className={cn(controlClass, 'w-[160px]')}
    />
  );
}

export function CheckboxFilter({ label, param }: { label: string; param: string }) {
  const { update, params } = useParamUpdater();
  return (
    <label className="flex items-center gap-1.5 text-sm">
      <input
        type="checkbox"
        checked={params.get(param) === '1'}
        onChange={(e) => update(param, e.target.checked ? '1' : null)}
        className="size-4 accent-accent"
      />
      {label}
    </label>
  );
}
