import { Check } from 'lucide-react';
import { Fragment } from 'react';
import { cn } from '@/components/ui/cn';

/** Numbered steps for multi-step flows (Send to lab, transfers, replace). */
export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol aria-label="Steps" className="mb-4 flex items-center gap-2 text-sm">
      {steps.map((label, i) => {
        const n = i + 1;
        const state = n < current ? 'done' : n === current ? 'current' : 'todo';
        return (
          <Fragment key={label}>
            {i > 0 ? <li aria-hidden className="h-px w-8 bg-line-strong" /> : null}
            <li
              aria-current={state === 'current' ? 'step' : undefined}
              className={cn(
                'flex items-center gap-2',
                state === 'todo' ? 'text-ink-3' : 'text-ink',
                state === 'current' && 'font-medium',
              )}
            >
              <span
                className={cn(
                  'grid size-[22px] place-items-center rounded-sm border text-xs font-semibold',
                  state === 'current' && 'border-accent bg-accent text-white',
                  state === 'done' && 'border-success-line bg-success-bg text-success-fg',
                  state === 'todo' && 'border-line-strong',
                )}
              >
                {state === 'done' ? <Check aria-hidden size={12} strokeWidth={2} /> : n}
              </span>
              {label}
              {state === 'done' ? <span className="sr-only"> (done)</span> : null}
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
