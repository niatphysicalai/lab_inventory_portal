'use client';

import { RotateCcw } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { Combobox, type ComboboxOption } from '@/components/ui/Combobox';
import { SearchField } from '@/components/ui/ListToolbar';

const ALL = '';

/**
 * Search, location and status filters for the Stock page. Values live in the URL (shareable, survive back
 * navigation); changing one returns to page 1. Lab options come from lab records (passed in by the page).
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
  const [resetKey, setResetKey] = useState(0);

  const currentQ = params.get('q')?.trim() ?? '';
  const currentLocation = params.get('location') ?? ALL;
  const currentStatus = params.get('status') ?? ALL;
  const hasActiveFilters = Boolean(currentQ || currentLocation || currentStatus);

  const prevQ = useRef(currentQ);
  const pendingReset = useRef(false);

  useEffect(() => {
    const clearedExternally =
      prevQ.current !== '' &&
      currentQ === '' &&
      (pendingReset.current || document.activeElement?.getAttribute('type') !== 'search');
    if (clearedExternally) {
      pendingReset.current = false;
      setResetKey((k) => k + 1);
    } else if (currentQ === '' && pendingReset.current) {
      pendingReset.current = false;
    }
    prevQ.current = currentQ;
  }, [currentQ]);

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    next.delete('page');
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  const resetAll = () => {
    const next = new URLSearchParams(params.toString());
    next.delete('q');
    next.delete('location');
    next.delete('status');
    next.delete('page');
    if (currentQ) {
      pendingReset.current = true;
    } else {
      setResetKey((k) => k + 1);
    }
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  return (
    <div
      className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5"
      aria-busy={pending || undefined}
    >
      <SearchField
        key={resetKey}
        label="Search stock"
        placeholder="Search item name, serial or tag"
        className="w-full max-w-[280px] min-w-[200px] sm:w-[250px]"
      />
      <Combobox
        ariaLabel="Location"
        className="w-[195px] max-w-full sm:w-[210px]"
        searchable
        searchPlaceholder="Search locations"
        options={[{ value: ALL, label: 'All locations' }, ...locations]}
        value={currentLocation}
        onChange={(v) => update('location', v)}
      />
      <Combobox
        ariaLabel="Status"
        className="w-[185px] max-w-full sm:w-[200px]"
        options={[{ value: ALL, label: 'All statuses' }, ...statuses]}
        value={currentStatus}
        onChange={(v) => update('status', v)}
      />
      {hasActiveFilters ? (
        <button
          type="button"
          onClick={resetAll}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-ink-2 transition-colors duration-150 hover:bg-subtle hover:text-brand-navy"
        >
          <RotateCcw aria-hidden size={13} strokeWidth={1.75} />
          Reset filters
        </button>
      ) : null}
    </div>
  );
}
