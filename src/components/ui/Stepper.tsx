import { Check } from 'lucide-react';
import { Fragment } from 'react';
import { cn } from '@/components/ui/cn';

/** Numbered steps for multi-step flows (Send to lab, transfers, replace). */
export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol aria-label="Steps" className="mb-5 flex flex-wrap items-center gap-2 text-sm">
      {steps.map((label, i) => {
        const n = i + 1;
        const state = n < current ? 'done' : n === current ? 'current' : 'todo';
        return (
          <Fragment key={label}>
            {i > 0 ? (
              <li
                aria-hidden
                className={cn(
                  'h-[2px] w-8 rounded-full',
                  state === 'todo' ? 'bg-line' : 'bg-accent-bright',
                )}
              />
            ) : null}
            <li
              aria-current={state === 'current' ? 'step' : undefined}
              className={cn(
                'flex items-center gap-2',
                state === 'todo' ? 'text-ink-3' : 'text-brand-navy',
                state === 'current' && 'font-semibold',
              )}
            >
              <span
                className={cn(
                  'tabular grid size-6 place-items-center rounded-md border text-xs font-semibold',
                  state === 'current' && 'border-accent bg-accent text-white',
                  state === 'done' && 'border-success-line bg-success-bg text-success-fg',
                  state === 'todo' && 'border-line-strong bg-surface text-ink-3',
                )}
              >
                {state === 'done' ? <Check aria-hidden size={13} strokeWidth={2.25} /> : n}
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
