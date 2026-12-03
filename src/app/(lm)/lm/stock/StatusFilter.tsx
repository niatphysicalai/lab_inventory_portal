'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { Combobox, type ComboboxOption } from '@/components/ui/Combobox';

/** Status filter for the Lab Manager Stock page. The value lives in the URL; changing it returns to page 1. */
export function StatusFilter({ statuses }: { statuses: ComboboxOption[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const update = (value: string) => {
    const next = new URLSearchParams(params.toString());
    next.delete('page');
    if (value) next.set('status', value);
    else next.delete('status');
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2" aria-busy={pending || undefined}>
      <Combobox
        ariaLabel="Status"
        className="w-[220px] max-w-full"
        options={[{ value: '', label: 'All statuses' }, ...statuses]}
        value={params.get('status') ?? ''}
        onChange={update}
      />
    </div>
  );
}
