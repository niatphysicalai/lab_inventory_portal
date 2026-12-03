'use client';

import {
  ArrowDown,
  ArrowUp,
  Check,
  CircleAlert,
  GripVertical,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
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
  const inputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const initial = (): Row[] =>
    base.items.map((i) => ({ key: i.id, id: i.id, label: i.label, original: i.label }));
  const [rows, setRows] = useState<Row[]>(initial);
  const [dragging, setDragging] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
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
      if (to < 0 || to >= rs.length || from === to) return rs;
      const next = [...rs];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item as Row);
      return next;
    });

  const handleAddItem = () => {
    const key = crypto.randomUUID();
    setRows((rs) => [...rs, { key, label: '' }]);
    setError(null);
    requestAnimationFrame(() => {
      inputRefs.current.get(key)?.focus();
    });
  };

  const handleSaveClick = () => {
    if (!rows.length) {
      setError('The checklist needs at least one item.');
      return;
    }
    const firstEmptyIndex = labels.findIndex((l) => !l);
    if (firstEmptyIndex !== -1) {
      setError('Every checklist item needs a label. Remove empty items or fill them in.');
      const emptyRow = rows[firstEmptyIndex];
      if (emptyRow) inputRefs.current.get(emptyRow.key)?.focus();
      return;
    }
    setError(null);
    setConfirm(true);
  };

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-subtle/50 px-4 py-2 text-xs text-ink-3">
        <span>Drag rows or use Up / Down to set the display order</span>
        <span className="tabular font-medium text-ink-2">
          {rows.length} {rows.length === 1 ? 'item' : 'items'}
        </span>
      </div>

      <ol aria-label="Checklist from tomorrow" className="divide-y divide-line">
        {rows.map((r, i) => {
          const isDragging = dragging === i;
          const isDropTarget = dragging !== null && dragOver === i && dragging !== i;
          const dropBefore = isDropTarget && dragging > i;
          const dropAfter = isDropTarget && dragging < i;

          return (
            <li
              key={r.key}
              draggable
              onDragStart={(e) => {
                setDragging(i);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', String(i));
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOver !== i) setDragOver(i);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null) && dragOver === i) {
                  setDragOver(null);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragging !== null && dragging !== i) move(dragging, i);
                setDragging(null);
                setDragOver(null);
              }}
              onDragEnd={() => {
                setDragging(null);
                setDragOver(null);
              }}
              className={cn(
                'group relative grid grid-cols-[24px_28px_minmax(0,1fr)_auto] items-center gap-2.5 border-l-2 border-l-transparent px-3.5 py-2 transition-colors duration-150 hover:border-l-accent-line hover:bg-brand-surface/70',
                isDragging && 'border-l-accent-bright bg-subtle/80 opacity-60',
                isDropTarget && 'bg-accent-subtle/35',
              )}
            >
              {dropBefore ? (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-accent-bright"
                />
              ) : null}
              {dropAfter ? (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-accent-bright"
                />
              ) : null}

              <span
                aria-hidden
                className="grid size-6 shrink-0 cursor-grab place-items-center rounded-sm text-ink-3 transition-colors duration-150 group-hover:text-ink-2 active:cursor-grabbing"
              >
                <GripVertical size={16} strokeWidth={1.75} />
              </span>

              <span
                aria-hidden
                className={cn(
                  'tabular inline-flex h-6 min-w-7 shrink-0 items-center justify-center rounded-md border px-1.5 text-xs font-semibold transition-colors duration-150',
                  isDragging
                    ? 'border-accent-line bg-accent-subtle text-accent'
                    : 'border-line bg-subtle text-ink-2',
                )}
              >
                {i + 1}
              </span>

              <TextInput
                ref={(el) => {
                  if (el) inputRefs.current.set(r.key, el);
                  else inputRefs.current.delete(r.key);
                }}
                aria-label={`Checklist item ${i + 1}`}
                aria-invalid={!r.label.trim() ? true : undefined}
                maxLength={200}
                placeholder="Enter checklist item…"
                value={r.label}
                onChange={(e) => {
                  const nextValue = e.target.value;
                  setRows((rs) => rs.map((x, j) => (j === i ? { ...x, label: nextValue } : x)));
                  if (error) setError(null);
                }}
                className="min-w-0"
              />

              <span className="flex shrink-0 items-center gap-0.5">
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
                <span aria-hidden className="mx-0.5 h-4 w-px bg-line" />
                <IconButton
                  icon={Trash2}
                  label={`Remove “${r.label || 'item'}”`}
                  className="hover:bg-danger-bg hover:text-danger-fg"
                  onClick={() => {
                    setRows((rs) => rs.filter((_, j) => j !== i));
                    if (error) setError(null);
                  }}
                />
              </span>
            </li>
          );
        })}

        {!rows.length ? (
          <li className="px-4 py-8 text-center text-sm text-ink-2">
            The list is empty. Add at least one item before saving.
          </li>
        ) : null}
      </ol>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface px-4 py-2.5">
        <Button
          variant="secondary"
          size="sm"
          icon={Plus}
          disabled={rows.length >= 100}
          onClick={handleAddItem}
        >
          Add item
        </Button>
        <span className="tabular text-xs text-ink-3">{rows.length} / 100 max</span>
      </div>

      {error ? (
        <div
          role="alert"
          className="mx-4 mb-3 flex items-start gap-2 rounded-md border border-danger-line bg-danger-bg px-3 py-2 text-sm text-danger-fg"
        >
          <CircleAlert aria-hidden size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-b-lg border-t border-line bg-subtle/50 px-4 py-3">
        <div className="flex min-h-[28px] items-center">
          {dirty ? (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 rounded-md border border-warning-line bg-warning-bg px-2.5 py-0.5 text-xs font-medium text-warning-fg"
            >
              <span aria-hidden>●</span>
              Unsaved changes
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs text-ink-3">
              <Check aria-hidden size={14} strokeWidth={1.75} className="text-success-fg" />
              No unsaved changes
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="md"
            icon={RotateCcw}
            disabled={!dirty}
            onClick={() => {
              setRows(initial());
              setError(null);
            }}
          >
            Undo changes
          </Button>
          <Button variant="primary" size="md" disabled={!dirty} onClick={handleSaveClick}>
            Save checklist
          </Button>
        </div>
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
        <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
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
