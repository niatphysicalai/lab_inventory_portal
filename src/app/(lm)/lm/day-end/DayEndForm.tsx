'use client';

import { ListChecks } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useCommand } from '@/client/use-command';
import { formatDate } from '@/client/format';
import { closeDay } from '@/data-access/lm-client/audits';
import type { LmDayEndView } from '@/data-access/views-lm-audits';
import { IconTile } from '@/components/lm/parts';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChangeSummary } from '@/components/ui/ChangeSummary';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

/**
 * Ticks stay on this page until the day is closed (no draft is stored), so reloading clears them.
 * A closed day shows its saved list with what was ticked, read-only.
 */
export function DayEndForm({ view }: { view: LmDayEndView }) {
  const router = useRouter();
  const closed = !!view.record;
  const [ticked, setTicked] = useState<Set<string>>(
    () => new Set(view.items.filter((i) => i.ticked).map((i) => i.id)),
  );
  const [confirm, setConfirm] = useState(false);
  const cmd = useCommand(closeDay);
  const total = view.items.length;
  const done = ticked.size;
  const all = done === total;

  const toggle = (id: string) =>
    setTicked((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const close = async () => {
    const r = await cmd.run([...ticked]);
    if (r.ok) {
      setConfirm(false);
      router.refresh();
    }
  };

  return (
    <>
      <Card className="max-w-3xl p-5">
        <div className="flex items-center gap-3.5">
          <IconTile className="bg-sage">
            <ListChecks strokeWidth={1.75} />
          </IconTile>
          <p className="tabular min-w-0 text-base font-medium text-ink" aria-live="polite">
            {done} of {total} done
            {view.checklist
              ? ` · list in use since ${formatDate(view.checklist.effectiveFrom)}`
              : ''}
          </p>
        </div>
        <ul className="mt-4 space-y-2">
          {view.items.map((i) => (
            <li key={i.id} className="min-w-0">
              <label className="flex min-h-12 cursor-pointer items-center gap-3.5 rounded-2xl bg-[#f4f5f1] px-4 py-3 text-base font-medium text-ink transition-colors duration-150 hover:bg-subtle has-checked:bg-sage/35 has-[:disabled]:cursor-default">
                <input
                  type="checkbox"
                  className="size-5 shrink-0 cursor-pointer accent-ink disabled:cursor-default"
                  checked={closed ? i.ticked : ticked.has(i.id)}
                  disabled={closed}
                  onChange={() => toggle(i.id)}
                />
                {i.label}
              </label>
            </li>
          ))}
        </ul>
        {closed ? null : (
          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-5">
            <Button variant="primary" disabled={!all} onClick={() => setConfirm(true)}>
              Close the day
            </Button>
            {all ? null : (
              <span className="text-sm text-ink-2">Tick all {total} items to close the day.</span>
            )}
          </div>
        )}
      </Card>
      <ConfirmDialog
        open={confirm}
        onClose={() => {
          setConfirm(false);
          cmd.reset();
        }}
        title="Close the day?"
        confirmLabel="Close the day"
        pendingLabel="Closing…"
        onConfirm={close}
        pending={cmd.pending}
        error={cmd.error}
      >
        <p className="text-sm">This is what will change:</p>
        <ChangeSummary
          rows={[
            ['Day', formatDate(view.day)],
            ['Items ticked', `${done} of ${total}`],
            ['After closing', 'The day is saved with your name and can’t be changed'],
          ]}
        />
      </ConfirmDialog>
    </>
  );
}
