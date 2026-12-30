import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';

/** What will change, shown before every state-changing confirmation (PRD §7; COMPONENT_SPECIFICATIONS §14). */
export function ChangeSummary({ rows }: { rows: [label: string, value: ReactNode][] }) {
  return (
    <dl className="mt-3 grid grid-cols-[130px_1fr] gap-x-3 gap-y-2 rounded-2xl border border-line bg-brand-surface p-4 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-ink-2">{label}</dt>
          <dd className="flex flex-wrap items-center gap-1.5">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** "A → B" with a text alternative for screen readers. */
export function Change({ from, to }: { from: ReactNode; to: ReactNode }) {
  return (
    <>
      {from}
      <ArrowRight aria-hidden size={14} strokeWidth={1.5} className="text-ink-3" />
      <span className="sr-only">changes to</span>
      {to}
    </>
  );
}
