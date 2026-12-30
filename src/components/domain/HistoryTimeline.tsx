import { ArrowRight } from 'lucide-react';
import type { HistoryLineView } from '@/contracts';
import { formatDate, formatTime, istDay } from '@/client/format';
import { HISTORY_PHRASE } from '@/components/copy/labels';
import { PhotoThumb } from '@/components/domain/PhotoThumb';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { cn } from '@/components/ui/cn';

const PHOTO_LABEL: Partial<Record<HistoryLineView['eventType'], string>> = {
  HANDED_OVER: 'Hand-over',
  RETURN_ACCEPTED: 'Return',
  RETURN_PROBLEM_RECORDED: 'Return',
  FLAGGED: 'Flag',
  AUDIT_RESULT: 'Audit',
};

/**
 * Permanent, read-only history (FR-20; COMPONENT_SPECIFICATIONS §16). Newest first, grouped by IST day.
 * There are deliberately no edit, delete or hide controls.
 */
export function HistoryTimeline({
  lines,
  highlightId,
  labNames,
}: {
  lines: HistoryLineView[];
  highlightId?: string;
  labNames: Record<string, string>;
}) {
  return (
    <ol className="px-4">
      {lines.map((h, index) => {
        const previous = lines[index - 1];
        const showDay = !previous || istDay(previous.occurredAt) !== istDay(h.occurredAt);
        const sameResponsible = h.fromResponsibleId === h.toResponsibleId;
        const toLab = h.toLabId ? labNames[h.toLabId] : undefined;
        const fromLab = h.fromLabId ? labNames[h.fromLabId] : undefined;
        return (
          <li key={h.id} id={`entry-${h.id}`}>
            {showDay ? (
              <p className="border-b border-line pt-4 pb-1.5 text-xs font-semibold tracking-[0.02em] text-brand-navy uppercase">
                {formatDate(h.occurredAt)}
              </p>
            ) : null}
            <div
              className={cn(
                'grid grid-cols-[56px_1fr] gap-3 border-b border-line py-3',
                h.id === highlightId && '-mx-2 rounded-sm bg-warning-bg px-2',
              )}
            >
              <time dateTime={h.occurredAt} className="font-mono text-xs text-ink-3">
                {formatTime(h.occurredAt)}
              </time>
              <div className="text-sm">
                <p>
                  <span className="font-medium">{h.actor.name}</span> {HISTORY_PHRASE[h.eventType]}
                  {h.quantity > 1 ? ` (${h.quantity} units)` : ''}
                  {toLab && fromLab && toLab !== fromLab
                    ? ` · ${fromLab} → ${toLab}`
                    : toLab
                      ? ` · ${toLab}`
                      : fromLab
                        ? ` · from ${fromLab}`
                        : ''}
                  {h.id === highlightId ? (
                    <span className="sr-only"> (the entry you opened)</span>
                  ) : null}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-2">
                  {h.fromStatus && h.fromStatus !== h.toStatus ? (
                    <>
                      <StatusBadge status={h.fromStatus} />
                      <ArrowRight aria-hidden size={14} strokeWidth={1.5} className="text-ink-3" />
                      <span className="sr-only">changes to</span>
                    </>
                  ) : null}
                  {h.toStatus ? <StatusBadge status={h.toStatus} /> : null}
                  {h.toResponsible ? (
                    <span>
                      · Responsible:{' '}
                      {sameResponsible || !h.fromResponsible
                        ? `stays with ${h.toResponsible.name}`
                        : `${h.fromResponsible.name} → ${h.toResponsible.name}`}
                    </span>
                  ) : null}
                </div>
                {h.note ? (
                  <p className="mt-1.5 rounded-xl bg-brand-surface px-3 py-1.5 text-ink-2">
                    “{h.note}”
                  </p>
                ) : null}
                {h.photoUrl ? (
                  <div className="mt-2">
                    <PhotoThumb
                      url={h.photoUrl}
                      label={PHOTO_LABEL[h.eventType] ?? 'Evidence'}
                      description={`Taken by ${h.actor.name} on ${formatDate(h.occurredAt)}, ${formatTime(h.occurredAt)} IST.`}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
