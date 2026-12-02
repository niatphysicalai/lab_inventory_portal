'use client';

import { ArrowDown, ArrowUp, GripVertical, Plus, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { ChecklistVersion } from '@/contracts';
import { updateChecklist } from '@/data-access/client';
import { formatDate } from '@/client/format';
import { useCommand } from '@/client/use-command';
import { Button, IconButton } from '@/components/ui/Button';
import { ChangeSummary } from '@/components/ui/ChangeSummary';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { TextInput } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/components/ui/cn';

interface Row {
  key: string;
  id?: string;
  label: string;
  original?: string;
}

/**
 * Edit the day-end checklist (FR-18): add, rename, reorder (drag, or Move up / Move down for keyboard
 * users — WCAG 2.5.7) and remove. Changes apply from the next day.
 */
export function ChecklistEditor({ base, tomorrow }: { base: ChecklistVersion; tomorrow: string }) {
  const router = useRouter();
  const toast = useToast();
  const initial = (): Row[] =>
    base.items.map((i) => ({ key: i.id, id: i.id, label: i.label, original: i.label }));
  const [rows, setRows] = useState<Row[]>(initial);
  const [dragging, setDragging] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cmd = useCommand(updateChecklist);

  const labels = rows.map((r) => r.label.trim());
  const dirty = JSON.stringify(labels) !== JSON.stringify(base.items.map((i) => i.label));
  const added = rows.filter((r) => !r.id).map((r) => r.label.trim());
  const renamed = rows
    .filter((r) => r.id && r.original !== r.label.trim())
    .map((r) => `“${r.original}” → “${r.label.trim()}”`);
  const removed = base.items.filter((i) => !rows.some((r) => r.id === i.id)).map((i) => i.label);
  const move = (from: number, to: number) =>
    setRows((rs) => {
      if (to < 0 || to >= rs.length) return rs;
      const next = [...rs];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item as Row);
      return next;
    });

  return (
    <div>
      <ol
        aria-label="Checklist from tomorrow"
        className="overflow-hidden rounded-md border border-line bg-surface"
      >
        {rows.map((r, i) => (
          <li
            key={r.key}
            draggable
            onDragStart={() => setDragging(i)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (dragging !== null) move(dragging, i);
              setDragging(null);
            }}
            onDragEnd={() => setDragging(null)}
            className={cn(
              'grid grid-cols-[20px_24px_1fr_auto] items-center gap-2 border-b border-line px-3 py-1.5 last:border-b-0',
              dragging === i && 'bg-subtle',
            )}
          >
            <GripVertical
              aria-hidden
              size={16}
              strokeWidth={1.5}
              className="cursor-grab text-ink-3"
            />
            <span className="tabular text-xs text-ink-3">{i + 1}</span>
            <TextInput
              aria-label={`Checklist item ${i + 1}`}
              aria-invalid={!r.label.trim() ? true : undefined}
              maxLength={200}
              value={r.label}
              onChange={(e) =>
                setRows((rs) => rs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))
              }
              className="h-[30px]"
            />
            <span className="flex">
              <IconButton
                icon={ArrowUp}
                label={`Move “${r.label || 'item'}” up`}
                disabled={i === 0}
                onClick={() => move(i, i - 1)}
              />
              <IconButton
                icon={ArrowDown}
                label={`Move “${r.label || 'item'}” down`}
                disabled={i === rows.length - 1}
                onClick={() => move(i, i + 1)}
              />
              <IconButton
                icon={X}
                label={`Remove “${r.label || 'item'}”`}
                onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
              />
            </span>
          </li>
        ))}
        {!rows.length ? (
          <li className="px-3 py-4 text-sm text-ink-2">
            The list is empty. Add at least one item.
          </li>
        ) : null}
      </ol>
      <div className="mt-2 flex items-center gap-2">
        <Button
          size="sm"
          icon={Plus}
          disabled={rows.length >= 100}
          onClick={() => setRows((rs) => [...rs, { key: crypto.randomUUID(), label: '' }])}
        >
          Add item
        </Button>
        {dirty ? (
          <Button size="sm" variant="ghost" onClick={() => setRows(initial())}>
            Undo my changes
          </Button>
        ) : null}
      </div>
      {error ? <p className="mt-2 text-sm text-danger-fg">{error}</p> : null}
      <div className="mt-4">
        <Button
          variant="primary"
          disabled={!dirty}
          onClick={() => {
            if (!rows.length) return setError('The checklist needs at least one item.');
            if (labels.some((l) => !l))
              return setError(
                'Every checklist item needs a label. Remove empty items or fill them in.',
              );
            setError(null);
            setConfirm(true);
          }}
        >
          Save checklist
        </Button>
      </div>
      <ConfirmDialog
        open={confirm}
        onClose={() => {
          setConfirm(false);
          cmd.reset();
        }}
        title="Save the checklist?"
        confirmLabel="Save checklist"
        pendingLabel="Saving…"
        pending={cmd.pending}
        error={cmd.error}
        onConfirm={async () => {
          const r = await cmd.run({
            items: rows.map((x) => ({ ...(x.id ? { id: x.id } : {}), label: x.label.trim() })),
          });
          if (r.ok) {
            setConfirm(false);
            toast('Checklist saved. It applies from tomorrow.');
            router.refresh();
          }
        }}
      >
        <ul className="list-disc pl-5">
          {added.map((a) => (
            <li key={`a-${a}`}>Added: “{a}”</li>
          ))}
          {renamed.map((a) => (
            <li key={`r-${a}`}>Renamed: {a}</li>
          ))}
          {removed.map((a) => (
            <li key={`d-${a}`}>Removed: “{a}”</li>
          ))}
          <li>Order: {rows.length} items in the order shown</li>
        </ul>
        <ChangeSummary
          rows={[
            ['Applies from', `${formatDate(tomorrow)} (tomorrow)`],
            ['Not changed', 'Today’s checklist and days already closed'],
          ]}
        />
      </ConfirmDialog>
    </div>
  );
}
