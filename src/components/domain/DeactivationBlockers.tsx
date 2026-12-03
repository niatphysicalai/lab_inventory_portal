import { Check, X } from 'lucide-react';
import Link from 'next/link';
import type { StockRow } from '@/contracts';
import { deactivationBlockers } from '@/client/presenters';
import { formatCount } from '@/client/format';

/** What still prevents a Closing lab from becoming Deactivated (design S-02b). There is no "finish" button. */
export function DeactivationBlockers({
  labId,
  labName,
  rows,
}: {
  labId: string;
  labName: string;
  rows: StockRow[];
}) {
  const blockers = deactivationBlockers(labId, rows);
  return (
    <section
      aria-labelledby="blockers-title"
      className="mb-5 overflow-hidden rounded-lg border border-l-[3px] border-warning-line border-l-warning-fg bg-surface shadow-card"
    >
      <header className="border-b border-warning-line bg-warning-bg px-4 py-3 text-sm">
        <h2 id="blockers-title" className="text-base font-semibold text-ink">
          {labName} is closing.
        </h2>
        <p className="mt-0.5 text-ink-2">
          It becomes Deactivated when you have accepted every item handed back. There is no separate
          “finish” step.
        </p>
      </header>
      <ul>
        {blockers.map((b) => (
          <li
            key={b.key}
            className="grid grid-cols-[minmax(0,1fr)_56px_96px_auto] items-center gap-3 border-b border-line px-4 py-2.5 text-sm last:border-b-0"
          >
            <span className="min-w-0">{b.label}</span>
            <span className="tabular text-right font-medium">{formatCount(b.units)}</span>
            {b.units > 0 ? (
              <span className="flex items-center gap-1 font-medium text-danger-fg">
                <X aria-hidden size={14} strokeWidth={1.5} />
                Blocking
              </span>
            ) : (
              <span className="flex items-center gap-1 font-medium text-success-fg">
                <Check aria-hidden size={14} strokeWidth={1.5} />
                Done
              </span>
            )}
            <span>
              {b.units > 0 && b.href ? (
                <Link href={b.href} className="text-accent hover:underline">
                  {b.linkLabel}
                </Link>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
