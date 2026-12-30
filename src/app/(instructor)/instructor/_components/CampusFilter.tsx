'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import type { AssignedLabRef } from '@/data-access/instructor/views';
import { controlClass } from '@/components/ui/Field';
import { cn } from '@/components/ui/cn';

interface CampusFilterProps {
  labs: AssignedLabRef[];
  selectedLabId: string | null;
}

/** Accessible assigned-campus selector synced to `?labId=` in the URL. */
export function CampusFilter({ labs, selectedLabId }: CampusFilterProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  function handleChange(nextLabId: string) {
    const next = new URLSearchParams(searchParams.toString());
    if (nextLabId) {
      next.set('labId', nextLabId);
    } else {
      next.delete('labId');
    }
    const qs = next.toString();
    startTransition(() => {
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    });
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-3">
      <label
        htmlFor="instructor-campus-filter"
        className="text-sm font-medium whitespace-nowrap text-ink"
      >
        Assigned campus
      </label>
      <select
        id="instructor-campus-filter"
        aria-label="Assigned campus"
        aria-busy={isPending || undefined}
        value={selectedLabId ?? ''}
        onChange={(e) => handleChange(e.target.value)}
        className={cn(
          controlClass,
          'read-only:bg-surface! read-only:text-ink! w-full max-w-full min-w-[220px] cursor-pointer pr-8 sm:w-auto',
        )}
      >
        <option value="">All assigned campuses</option>
        {labs.map((lab) => (
          <option key={lab.id} value={lab.id}>
            {lab.name}
            {lab.lifecycle === 'CLOSING' ? ' (Closing)' : ''}
          </option>
        ))}
      </select>
    </div>
  );
}
