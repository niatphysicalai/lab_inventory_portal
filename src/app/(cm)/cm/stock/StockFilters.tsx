'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { Combobox, type ComboboxOption } from '@/components/ui/Combobox';

const ALL = '';

/**
 * Location and status filters for the Stock page. Values live in the URL (shareable, survive back navigation);
 * changing one goes back to page 1. Lab options come from lab records (passed in by the page).
 */
export function StockFilters({
  locations,
  statuses,
}: {
  locations: ComboboxOption[];
  statuses: ComboboxOption[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    next.delete('page');
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2" aria-busy={pending || undefined}>
      <Combobox
        ariaLabel="Location"
        className="w-[220px] max-w-full"
        searchable
        searchPlaceholder="Search locations"
        options={[{ value: ALL, label: 'All locations' }, ...locations]}
        value={params.get('location') ?? ALL}
        onChange={(v) => update('location', v)}
      />
      <Combobox
        ariaLabel="Status"
        className="w-[220px] max-w-full"
        options={[{ value: ALL, label: 'All statuses' }, ...statuses]}
        value={params.get('status') ?? ALL}
        onChange={(v) => update('status', v)}
      />
    </div>
  );
}
