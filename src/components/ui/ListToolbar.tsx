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
    <div className="mb-5 flex min-w-0 flex-wrap items-center gap-2.5 rounded-lg border border-line bg-surface p-3.5 shadow-card">
      {children}
      {count !== undefined ? (
        <span aria-live="polite" className="tabular ml-auto px-1 text-xs font-medium text-ink-2">
          {count}
        </span>
      ) : null}
    </div>
  );
}

/** Debounced list search (300 ms) bound to a URL param. */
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
    <div className={cn('relative w-full max-w-[380px] min-w-[200px] sm:w-[320px]', className)}>
      <Search
        aria-hidden
        size={15}
        strokeWidth={1.75}
        className="pointer-events-none absolute top-[12px] left-3.5 text-ink-3"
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
        className={cn(inputClass, 'bg-subtle/70 pl-10')}
      />
    </div>
  );
}

/**
 * Clean select filter without redundant "Lab:" / "Status:" prefixes on every option.
 * Uses semantic default allLabel (e.g. "All labs", "All statuses") unless overridden.
 */
export function FilterSelect({
  label,
  param,
  options,
  allLabel,
  prefix = false,
}: {
  label: string;
  param: string;
  options: { value: string; label: string }[];
  allLabel?: string;
  /** Keep "Label: Value" prefix only when context is ambiguous (e.g. Sort). */
  prefix?: boolean;
}) {
  const { update, params } = useParamUpdater();
  const current = params.get(param) ?? '';
  const defaultAll =
    allLabel ??
    (label.toLowerCase().endsWith('s')
      ? `All ${label.toLowerCase()}`
      : `All ${label.toLowerCase()}s`);
  return (
    <Combobox
      ariaLabel={label}
      value={current}
      onChange={(v) => update(param, v || null)}
      searchable={options.length > 8}
      searchPlaceholder={`Search ${label.toLowerCase()}`}
      options={[
        { value: '', label: prefix ? `${label}: ${allLabel ?? 'All'}` : defaultAll },
        ...options.map((o) => ({
          value: o.value,
          label: prefix ? `${label}: ${o.label}` : o.label,
        })),
      ]}
      className="w-auto max-w-[240px] min-w-[155px]"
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
      className={cn(controlClass, 'tabular w-[156px] cursor-pointer')}
    />
  );
}

export function CheckboxFilter({ label, param }: { label: string; param: string }) {
  const { update, params } = useParamUpdater();
  return (
    <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-line bg-surface px-3 text-sm text-ink transition-colors hover:border-line-strong">
      <input
        type="checkbox"
        checked={params.get(param) === '1'}
        onChange={(e) => update(param, e.target.checked ? '1' : null)}
        className="size-4 cursor-pointer accent-accent"
      />
      <span>{label}</span>
    </label>
  );
}
