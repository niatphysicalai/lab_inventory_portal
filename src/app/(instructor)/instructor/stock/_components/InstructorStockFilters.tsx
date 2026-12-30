'use client';

import { RotateCcw } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { INVENTORY_STATUSES, INVENTORY_STATUS_LABEL, type InventoryStatus } from '@/contracts';
import type { AssignedLabRef } from '@/data-access/instructor/views';
import { controlClass } from '@/components/ui/Field';
import { cn } from '@/components/ui/cn';

const CAMPUS_STATUSES: readonly InventoryStatus[] = INVENTORY_STATUSES.filter(
  (status) => status !== 'WITH_CENTRAL_MANAGER',
);

/**
 * URL-backed Assigned Campus and Inventory Status filters for Instructor Stock.
 * Changing any filter updates the URL query string and resets pagination to page 1.
 */
export function InstructorStockFilters({ assignedLabs }: { assignedLabs: AssignedLabRef[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const currentLabId = params.get('labId') ?? '';
  const currentStatus = params.get('status') ?? '';
  const hasSelectFilters = Boolean(currentLabId || currentStatus);

  const update = (key: 'labId' | 'status', value: string) => {
    const next = new URLSearchParams(params.toString());
    next.delete('page');
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    startTransition(() => {
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    });
  };

  const clearSelectFilters = () => {
    const next = new URLSearchParams(params.toString());
    next.delete('labId');
    next.delete('status');
    next.delete('page');
    const qs = next.toString();
    startTransition(() => {
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    });
  };

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2.5" aria-busy={pending || undefined}>
      {assignedLabs.length > 1 ? (
        <div className="min-w-0">
          <label htmlFor="instructor-stock-campus" className="sr-only">
            Assigned campus
          </label>
          <select
            id="instructor-stock-campus"
            aria-label="Assigned campus"
            value={currentLabId}
            onChange={(e) => update('labId', e.target.value)}
            className={cn(
              controlClass,
              'read-only:bg-surface! read-only:text-ink! w-full max-w-[240px] min-w-[180px] cursor-pointer pr-8 sm:w-auto',
            )}
          >
            <option value="">All assigned campuses</option>
            {assignedLabs.map((lab) => (
              <option key={lab.id} value={lab.id}>
                {lab.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="min-w-0">
        <label htmlFor="instructor-stock-status" className="sr-only">
          Inventory status
        </label>
        <select
          id="instructor-stock-status"
          aria-label="Inventory status"
          value={currentStatus}
          onChange={(e) => update('status', e.target.value)}
          className={cn(
            controlClass,
            'read-only:bg-surface! read-only:text-ink! w-full max-w-[230px] min-w-[175px] cursor-pointer pr-8 sm:w-auto',
          )}
        >
          <option value="">All statuses</option>
          {CAMPUS_STATUSES.map((status) => (
            <option key={status} value={status}>
              {INVENTORY_STATUS_LABEL[status]}
            </option>
          ))}
        </select>
      </div>

      {hasSelectFilters ? (
        <button
          type="button"
          onClick={clearSelectFilters}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium text-ink-2 transition-colors duration-150 hover:bg-subtle hover:text-brand-navy"
        >
          <RotateCcw aria-hidden="true" size={13} strokeWidth={1.75} />
          Clear filters
        </button>
      ) : null}
    </div>
  );
}
