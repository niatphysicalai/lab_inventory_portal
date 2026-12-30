'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { controlClass } from '@/components/ui/Field';
import { cn } from '@/components/ui/cn';

interface CampusOption {
  id: string;
  name: string;
}

/** Accessible assigned-campus filter that updates `?labId=` in the URL. */
export function InstructorStudentsFilter({ labs }: { labs: CampusOption[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  if (labs.length <= 1) return null;

  const currentLabId = params.get('labId') ?? '';
  const selected = labs.some((l) => l.id === currentLabId) ? currentLabId : '';

  const onChange = (value: string) => {
    const next = new URLSearchParams(params.toString());
    next.delete('page');
    if (value) next.set('labId', value);
    else next.delete('labId');
    const qs = next.toString();
    startTransition(() => {
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    });
  };

  return (
    <select
      aria-label="Filter by campus"
      aria-busy={pending || undefined}
      value={selected}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        controlClass,
        'read-only:bg-surface! read-only:text-ink! w-full max-w-[280px] cursor-pointer pr-8 sm:w-auto sm:min-w-[200px]',
      )}
    >
      <option value="">All assigned campuses</option>
      {labs.map((lab) => (
        <option key={lab.id} value={lab.id}>
          {lab.name}
        </option>
      ))}
    </select>
  );
}
