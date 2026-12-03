/**
 * History presentation grouping (Q-22, product-owner decision 2026-12-02): lines written by ONE command
 * share a correlation id and are shown as a single entry that expands into its detailed lines.
 * Storage is unchanged: every status change is still its own permanent line ("no step is skipped").
 */
import { HISTORY_EVENT_TYPES, type HistoryEventType } from '@/contracts/domain/enums';

export interface GroupableLine {
  id: string;
  correlationId: string;
  occurredAt: Date | string;
  eventType: HistoryEventType;
}

export interface HistoryGroup<L extends GroupableLine> {
  correlationId: string;
  occurredAt: Date | string;
  /** The line that best summarises the group: the last step taken. */
  headline: L;
  /** Every line of the command, oldest first. */
  lines: L[];
}

const time = (v: Date | string) => (v instanceof Date ? v.getTime() : Date.parse(v));
/** Lines of one command share a timestamp; the event order (creation before sending, etc.) breaks ties. */
const rank = (e: HistoryEventType) => HISTORY_EVENT_TYPES.indexOf(e);

/** Groups lines by correlation id. Groups are returned newest first; lines inside a group oldest first. */
export function groupHistory<L extends GroupableLine>(lines: readonly L[]): HistoryGroup<L>[] {
  const byCorrelation = new Map<string, L[]>();
  for (const line of lines) {
    const list = byCorrelation.get(line.correlationId);
    if (list) list.push(line);
    else byCorrelation.set(line.correlationId, [line]);
  }
  const groups: HistoryGroup<L>[] = [];
  for (const [correlationId, list] of byCorrelation) {
    const ordered = [...list].sort(
      (a, b) => time(a.occurredAt) - time(b.occurredAt) || rank(a.eventType) - rank(b.eventType),
    );
    groups.push({
      correlationId,
      occurredAt: ordered[ordered.length - 1]!.occurredAt,
      headline: ordered[ordered.length - 1]!,
      lines: ordered,
    });
  }
  return groups.sort((a, b) => time(b.occurredAt) - time(a.occurredAt));
}
