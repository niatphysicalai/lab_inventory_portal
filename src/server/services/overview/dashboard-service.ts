/**
 * Central Manager Home dashboard (D-029): task-oriented reads derived entirely from real records.
 * Read-only. Nothing is stored for the dashboard and nothing is invented: "Supplying campus" is never
 * guessed, and every sentence comes from history lines, shipments, requests, problems or day-end records.
 * Pages refresh on load; there are no live updates (PRD §2).
 */
import type { AuthContext } from '@/contracts/auth/context';
import type { HistoryEventType, ProblemSource } from '@/contracts/domain/enums';
import type {
  DashboardActivityEntry,
  DashboardView,
  NavCountsView,
  YesterdayKind,
} from '@/data-access/views-home';
import { classifyRequest } from '@/domain/movement/fulfilment';
import { addDays, istDay } from '@/domain/time';
import {
  closureState,
  listLabSummaries,
  listProblems,
  listShipmentSummaries,
  listTransferRequests,
} from '@/server/repositories/read';
import {
  centralAvailability,
  dashboardCounts,
  historyLinesForDashboard,
  type DashboardHistoryRow,
} from '@/server/repositories/read/dashboard';
import { monitoringService } from '@/server/services/overview/monitoring-service';
import { nowOf, requirePermission, type ServiceDeps } from '@/server/services/shared/context';
import { forbidden } from '@/server/services/shared/errors';

const DAY_MS = 86_400_000;
const CARD_LIMIT = 5;
const YESTERDAY_LIST_LIMIT = 8;
const RECENT_LIMIT = 8;

const PROBLEM_LABEL: Record<ProblemSource, string> = {
  FLAGGED_ON_RECEIPT: 'Flagged on receipt',
  AUDIT_MISSING: 'Missing in an audit',
  RETURN_MISSING_OR_DAMAGED: 'Missing or damaged on return',
};

function requireCentralManager(ctx: AuthContext) {
  requirePermission(ctx, 'home.read');
  // Other roles' Home screens come in their own milestones and show only their own work.
  if (ctx.role !== 'CENTRAL_MANAGER') throw forbidden();
}

/** The UTC instants where the IST calendar day `day` starts and ends (end exclusive). */
export function istDayRange(day: string): { from: Date; to: Date } {
  return {
    from: new Date(`${day}T00:00:00+05:30`),
    to: new Date(`${addDays(day, 1)}T00:00:00+05:30`),
  };
}

const ageDays = (now: Date, then: Date) =>
  Math.max(0, Math.floor((now.getTime() - then.getTime()) / DAY_MS));

/** One movement = all lines of one event type with the same correlation id. */
interface Movement {
  key: string;
  eventType: HistoryEventType;
  rows: DashboardHistoryRow[];
  units: number;
  at: Date;
}

function groupMovements(rows: DashboardHistoryRow[]): Movement[] {
  const map = new Map<string, Movement>();
  for (const r of rows) {
    const key = `${r.correlationId}:${r.eventType}`;
    const m = map.get(key);
    if (m) {
      m.rows.push(r);
      m.units += r.quantity;
      if (r.occurredAt > m.at) m.at = r.occurredAt;
    } else
      map.set(key, { key, eventType: r.eventType, rows: [r], units: r.quantity, at: r.occurredAt });
  }
  return [...map.values()].sort((a, b) => b.at.getTime() - a.at.getTime());
}

function itemsPhrase(m: Movement): string {
  const byItem = new Map<string, { name: string; qty: number }>();
  for (const r of m.rows) {
    const e = byItem.get(r.itemId);
    if (e) e.qty += r.quantity;
    else byItem.set(r.itemId, { name: r.itemName, qty: r.quantity });
  }
  const list = [...byItem.values()];
  if (list.length === 1) return `${list[0]!.qty} × ${list[0]!.name}`;
  const shown = list
    .slice(0, 2)
    .map((e) => e.name)
    .join(', ');
  const more = list.length - 2;
  return `${m.units} units (${shown}${more > 0 ? ` and ${more} more` : ''})`;
}

/** Plain-language description of a movement. Internal notes are never included. */
function describe(m: Movement): { kind: YesterdayKind; text: string } {
  const first = m.rows[0]!;
  const what = itemsPhrase(m);
  const to = first.toLabName ?? 'a campus';
  const from = first.fromLabName ?? 'a campus';
  const lab = first.toLabName ?? first.fromLabName ?? 'a campus';
  switch (m.eventType) {
    case 'SHIPMENT_SENT':
      return { kind: 'SENT', text: `Sent ${what} to ${to}` };
    case 'ACCEPTED':
      return first.shipmentKind === 'LAB_HANDBACK'
        ? { kind: 'RECEIVED_BACK', text: `Received back ${what} from ${from}` }
        : { kind: 'ACCEPTED', text: `${lab} accepted ${what}` };
    case 'FLAGGED':
      return { kind: 'FLAGGED', text: `Flagged ${what} at ${lab}` };
    case 'TRANSFER_STARTED':
      return { kind: 'TRANSFER', text: `Started a transfer of ${what} from ${from} to ${to}` };
    case 'TRANSFER_SHIPPED':
      return { kind: 'OTHER', text: `${from} shipped ${what} to ${to}` };
    case 'HANDBACK_SHIPPED':
      return { kind: 'OTHER', text: `${from} shipped ${what} back to the Central Manager` };
    case 'PREPARED_FOR_CENTRAL':
      return { kind: 'OTHER', text: `${from} prepared ${what} for the Central Store` };
    case 'SHIPPED_TO_CENTRAL':
      return { kind: 'OTHER', text: `${from} shipped ${what} to the Central Store` };
    case 'STOCK_CORRECTED':
      return { kind: 'CORRECTION', text: `Corrected the stock record of ${what}` };
    case 'STOCK_CREATED':
      return { kind: 'OTHER', text: `Added ${what} to the Central Store` };
    case 'AUDIT_RESULT':
      return { kind: 'OTHER', text: `Audit result recorded for ${what} at ${lab}` };
    case 'RESPONSIBILITY_REASSIGNED':
      return { kind: 'OTHER', text: `Moved responsibility for ${what} to another person` };
    case 'REQUEST_APPROVED_RESERVED':
      return { kind: 'OTHER', text: `Reserved ${what} for a student at ${lab}` };
    case 'HANDED_OVER':
      return { kind: 'OTHER', text: `Handed over ${what} to a student at ${lab}` };
    case 'STUDENT_ACCEPTED':
      return { kind: 'OTHER', text: `A student accepted ${what} at ${lab}` };
    case 'RETURN_STARTED':
      return { kind: 'OTHER', text: `A student started returning ${what} at ${lab}` };
    case 'RETURN_ACCEPTED':
      return { kind: 'OTHER', text: `${lab} accepted the return of ${what}` };
    case 'RETURN_PROBLEM_RECORDED':
      return { kind: 'FLAGGED', text: `A problem was recorded on the return of ${what} at ${lab}` };
  }
}

function entryOf(m: Movement, userId: string): DashboardActivityEntry {
  const first = m.rows[0]!;
  const { kind, text } = describe(m);
  const oneItem = new Set(m.rows.map((r) => r.itemId)).size === 1;
  return {
    id: m.key,
    kind,
    text,
    at: m.at.toISOString(),
    actorName: first.actorName,
    byYou: first.actorId === userId,
    href:
      kind === 'RECEIVED_BACK' && first.shipmentId
        ? `/cm/incoming/${first.shipmentId}`
        : oneItem
          ? `/cm/items/${first.itemId}`
          : null,
  };
}

export const dashboardService = {
  /** Counts for the sidebar badges. Home uses the same query, so the numbers always match. */
  async navCounts(deps: ServiceDeps, ctx: AuthContext): Promise<NavCountsView> {
    requireCentralManager(ctx);
    return dashboardCounts(deps.db);
  },

  async dashboard(deps: ServiceDeps, ctx: AuthContext): Promise<DashboardView> {
    requireCentralManager(ctx);
    const db = deps.db;
    const now = nowOf(deps);
    const today = istDay(now);
    const yesterday = addDays(today, -1);

    // Waiting requests, split with the shared classification so Home and Requests agree.
    const waiting = (
      await listTransferRequests(db, { state: 'WAITING' }, { page: 1, pageSize: 500 })
    ).rows;
    const itemIds = [
      ...new Set(
        waiting.flatMap((r) => r.lines.map((l) => l.itemId).filter((i): i is string => !!i)),
      ),
    ];
    const central = await centralAvailability(db, itemIds);
    const transferRequests: DashboardView['transferRequests']['items'] = [];
    const stockRequests: DashboardView['stockRequests']['items'] = [];
    let transferTotal = 0;
    let stockTotal = 0;
    for (const r of waiting) {
      const base = {
        id: r.id,
        lab: r.lab,
        lines: r.lines.map((l) => ({
          description: l.description,
          quantity: l.quantity,
          centralAvailable: l.itemId ? (central.get(l.itemId) ?? 0) : null,
        })),
        requestedBy: r.requestedBy.name,
        reason: r.reason,
        createdAt: r.createdAt.toISOString(),
        ageDays: ageDays(now, r.createdAt),
      };
      if (classifyRequest(r.lines, central) === 'CENTRAL_STORE') {
        stockTotal += 1;
        if (stockRequests.length < CARD_LIMIT)
          stockRequests.push({
            ...base,
            totalQuantity: r.lines.reduce((n, l) => n + l.quantity, 0),
          });
      } else {
        transferTotal += 1;
        if (transferRequests.length < CARD_LIMIT)
          transferRequests.push({ ...base, supplyingCampus: null, state: 'WAITING' });
      }
    }

    const [handbacks, problemList, counts, labs, dayEnd] = await Promise.all([
      listShipmentSummaries(
        db,
        { kind: 'LAB_HANDBACK', state: 'IN_TRANSIT' },
        { page: 1, pageSize: CARD_LIMIT },
      ),
      listProblems(db, {}, { page: 1, pageSize: CARD_LIMIT }),
      dashboardCounts(db),
      listLabSummaries(db, {}, today),
      monitoringService.dayEnd(deps, ctx, { day: today }),
    ]);

    // Lab operations: Closing labs, and Active labs that haven't closed today (IST), as on the Day-End page.
    const closing = [];
    for (const l of labs.filter((x) => x.lifecycle === 'CLOSING')) {
      const state = await closureState(db, l.id);
      closing.push({
        id: l.id,
        name: l.name,
        stillInLab: state.heldByStatus.IN_LAB ?? 0,
        onTheWay: state.heldByStatus.IN_TRANSIT ?? 0,
      });
    }
    const activeRows = dayEnd.filter((d) => d.lab.lifecycle === 'ACTIVE');
    const notClosedToday = activeRows
      .filter((d) => !d.closed)
      .map((d) => ({ id: d.lab.id, name: d.lab.name }));

    // Yesterday (previous IST calendar day) and recent activity, both from history lines.
    const range = istDayRange(yesterday);
    const yRows = await historyLinesForDashboard(db, range, 5000);
    const yMoves = groupMovements(yRows);
    const yEntries = yMoves.map((m) => entryOf(m, ctx.userId));
    const sum = (pred: (m: Movement) => boolean) =>
      yMoves.filter(pred).reduce((n, m) => n + m.units, 0);
    const handbackMoves = yMoves.filter(
      (m) => m.eventType === 'ACCEPTED' && m.rows[0]!.shipmentKind === 'LAB_HANDBACK',
    );
    const recentRows = await historyLinesForDashboard(db, {}, 200);
    const recent = groupMovements(recentRows)
      .slice(0, RECENT_LIMIT)
      .map((m) => entryOf(m, ctx.userId));

    return {
      today,
      overview: {
        requestsWaiting: counts.requests,
        incoming: counts.incoming,
        problems: counts.problems,
      },
      transferRequests: { total: transferTotal, items: transferRequests },
      stockRequests: { total: stockTotal, items: stockRequests },
      incoming: {
        total: handbacks.total,
        items: handbacks.rows.map((s) => ({
          id: s.id,
          lab: s.fromLab,
          units: s.units,
          itemsSummary: s.itemsSummary,
          shippedAt: s.shippedAt ? s.shippedAt.toISOString() : null,
          ageDays: ageDays(now, s.shippedAt ?? s.createdAt),
          status: 'In transit' as const,
        })),
      },
      problems: {
        total: counts.problems,
        items: problemList.rows.map((p) => ({
          id: p.id,
          source: p.source,
          sourceLabel: PROBLEM_LABEL[p.source],
          lab: p.lab,
          itemName: p.item.name,
          quantity: p.quantity,
          reportedAt: p.reportedAt.toISOString(),
          href: '/cm/problems',
        })),
      },
      yesterday: {
        day: yesterday,
        counts: {
          sentToCampuses: sum((m) => m.eventType === 'SHIPMENT_SENT'),
          receivedBack: new Set(handbackMoves.map((m) => m.rows[0]!.shipmentId)).size,
          transfersInitiated: yMoves.filter((m) => m.eventType === 'TRANSFER_STARTED').length,
          itemsAccepted: handbackMoves.reduce((n, m) => n + m.units, 0),
          itemsFlagged: sum((m) => m.eventType === 'FLAGGED'),
          corrections: yMoves.filter((m) => m.eventType === 'STOCK_CORRECTED').length,
        },
        entries: yEntries.slice(0, YESTERDAY_LIST_LIMIT),
        isEmpty: yEntries.length === 0,
      },
      labOperations: { today, closing, notClosedToday, activeLabs: activeRows.length },
      recent,
    };
  },
};
