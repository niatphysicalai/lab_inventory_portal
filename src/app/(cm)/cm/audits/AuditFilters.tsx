'use client';

import { RotateCcw } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { Combobox } from '@/components/ui/Combobox';
import { controlClass } from '@/components/ui/Field';
import { cn } from '@/components/ui/cn';

/** Filters for the Audits and Day-End Checklist pages. They write to the URL so the page stays shareable. */
function useParamUpdater() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, startTransition] = useTransition();

  const update = (key: string, value: string | null, alsoDelete?: string[]) => {
    const next = new URLSearchParams(params.toString());
    next.delete('page');
    if (alsoDelete) {
      for (const k of alsoDelete) next.delete(k);
    }
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  const reset = (keys: string[]) => {
    const next = new URLSearchParams(params.toString());
    next.delete('page');
    for (const k of keys) next.delete(k);
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  return { update, reset, params };
}

export function CampusFilter({
  options,
  param = 'campus',
  className,
}: {
  options: { value: string; label: string; hint?: string }[];
  param?: string;
  className?: string;
}) {
  const { update, params } = useParamUpdater();
  const current = params.get(param) ?? (param === 'campus' ? params.get('labId') : null) ?? '';

  return (
    <Combobox
      ariaLabel="Campus"
      searchable
      searchPlaceholder="Find a campus"
      className={cn('w-full max-w-[232px] min-w-[180px] sm:w-[220px]', className)}
      options={[{ value: '', label: 'All campuses' }, ...options]}
      value={current}
      onChange={(v) => update(param, v || null, param === 'campus' ? ['labId'] : undefined)}
    />
  );
}

/** Compact inclusive IST date-range inputs with subtle separator. */
export function AuditDateRange() {
  const { update, params } = useParamUpdater();
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';

  return (
    <div
      role="group"
      aria-label="Audit date range"
      className="flex min-w-0 flex-wrap items-center gap-1.5"
    >
      <input
        type="date"
        aria-label="From date"
        title="Audit date from"
        max={to || undefined}
        value={from}
        onChange={(e) => update('from', e.target.value || null)}
        className={cn(controlClass, 'tabular w-[144px] cursor-pointer px-2.5')}
      />
      <span aria-hidden className="px-0.5 text-xs font-medium text-ink-3 select-none">
        –
      </span>
      <input
        type="date"
        aria-label="To date"
        title="Audit date to"
        min={from || undefined}
        value={to}
        onChange={(e) => update('to', e.target.value || null)}
        className={cn(controlClass, 'tabular w-[144px] cursor-pointer px-2.5')}
      />
    </div>
  );
}

/** Missing-items toggle aligned with filter control height. */
export function AuditMissingFilter() {
  const { update, params } = useParamUpdater();
  const checked = params.get('missing') === '1';

  return (
    <label
      className={cn(
        'inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm whitespace-nowrap transition-colors duration-150 select-none',
        checked
          ? 'border-accent-line bg-accent-subtle/80 font-medium text-brand-navy'
          : 'border-line-strong bg-surface text-ink hover:border-brand-navy/45',
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => update('missing', e.target.checked ? '1' : null)}
        className="size-4 cursor-pointer accent-accent"
      />
      <span>Missing items only</span>
    </label>
  );
}

/** Subtle Reset link rendered only when at least one audit filter is active. */
export function AuditResetFilters() {
  const { reset, params } = useParamUpdater();
  const hasFilters = Boolean(
    params.get('campus') ||
    params.get('labId') ||
    params.get('from') ||
    params.get('to') ||
    params.get('missing') === '1',
  );

  if (!hasFilters) return null;

  return (
    <button
      type="button"
      onClick={() => reset(['campus', 'labId', 'from', 'to', 'missing'])}
      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs font-medium text-ink-2 transition-colors duration-150 hover:bg-subtle hover:text-accent"
    >
      <RotateCcw aria-hidden size={13} strokeWidth={1.75} />
      Reset
    </button>
  );
}

/** Day picker that cannot go past today (IST), because a future day cannot have a day-end record. */
export function DayPicker({ max, param = 'date' }: { max: string; param?: string }) {
  const { update, params } = useParamUpdater();
  return (
    <input
      type="date"
      aria-label="Day"
      max={max}
      value={params.get(param) ?? max}
      onChange={(e) => update(param, e.target.value || null)}
      className={cn(controlClass, 'tabular w-[156px] cursor-pointer')}
    />
  );
}
