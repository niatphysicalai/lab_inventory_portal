import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

/** Native <details> disclosure: keyboard accessible, no client JavaScript. */
export function Disclosure({
  summary,
  children,
  defaultOpen,
  className,
}: {
  summary: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  className?: string;
}) {
  return (
    <details open={defaultOpen} className={cn('group/disc min-w-0 text-sm', className)}>
      <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-sm text-ink-2 select-none hover:text-ink [&::-webkit-details-marker]:hidden">
        <ChevronRight
          aria-hidden
          className="size-4 shrink-0 transition-transform group-open/disc:rotate-90"
        />
        {summary}
      </summary>
      <div className="mt-1.5 pl-5">{children}</div>
    </details>
  );
}
