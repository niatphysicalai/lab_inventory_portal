'use client';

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
  const update = (key: string, value: string | null) => {
    const next = new URLSearchParams(params.toString());
    next.delete('page');
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };
  return { update, params };
}

export function CampusFilter({
  options,
  param = 'campus',
}: {
  options: { value: string; label: string; hint?: string }[];
  param?: string;
}) {
  const { update, params } = useParamUpdater();
  return (
    <Combobox
      ariaLabel="Campus"
      searchable
      searchPlaceholder="Find a campus"
      className="w-[240px]"
      options={[{ value: '', label: 'All campuses' }, ...options]}
      value={params.get(param) ?? ''}
      onChange={(v) => update(param, v || null)}
    />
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
      className={cn(controlClass, 'w-[160px]')}
    />
  );
}
