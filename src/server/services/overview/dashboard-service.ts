/**
 * Central Manager Home dashboard (D-029, simplified by D-030 §2): decision-oriented reads derived entirely
 * from real records. Read-only. Nothing is stored for the dashboard and nothing is invented: "Supplying
 * campus" is never guessed. Pages refresh on load; there are no live updates (PRD §2).
 */
import type { AuthContext } from '@/contracts/auth/context';
import type { DashboardView, NavCountsView } from '@/data-access/views-home';
import { classifyRequest } from '@/domain/movement/fulfilment';
import { istDay } from '@/domain/time';
import { closureState, listLabSummaries, listTransferRequests } from '@/server/repositories/read';
import {
  centralAvailability,
  dashboardCounts,
  outstandingCampusRequests,
  type OutstandingCampusRequestRow,
} from '@/server/repositories/read/dashboard';
import { monitoringService } from '@/server/services/overview/monitoring-service';
import { countOpenProblems } from '@/server/services/overview/problem-resolution-service';
import { nowOf, requirePermission, type ServiceDeps } from '@/server/services/shared/context';
import { forbidden } from '@/server/services/shared/errors';

const DAY_MS = 86_400_000;
const CARD_LIMIT = 5;

function requireCentralManager(ctx: AuthContext) {
  requirePermission(ctx, 'home.read');
  // Other roles' Home screens come in their own milestones and show only their own work.
  if (ctx.role !== 'CENTRAL_MANAGER') throw forbidden();
}

const ageDays = (now: Date, then: Date) =>
  Math.max(0, Math.floor((now.getTime() - then.getTime()) / DAY_MS));

/** Plain-language progress of one request to a campus. */
export function campusRequestProgress(r: OutstandingCampusRequestRow): string {
  if (r.state === 'WAITING')
    return `Waiting for ${r.responsibleName ?? 'the Lab Manager'} to prepare`;
  return r.shipmentState === 'IN_TRANSIT' ? 'On the way' : 'Prepared, waiting to ship';
}

export const dashboardService = {
  /** Counts for the sidebar badges (open problems only). */
  async navCounts(deps: ServiceDeps, ctx: AuthContext): Promise<NavCountsView> {
    requireCentralManager(ctx);
    const [counts, openProblems] = await Promise.all([
      dashboardCounts(deps.db),
      countOpenProblems(deps.db),
    ]);
    return { ...counts, problems: openProblems };
  },

  async dashboard(deps: ServiceDeps, ctx: AuthContext): Promise<DashboardView> {
    requireCentralManager(ctx);
    const db = deps.db;
    const now = nowOf(deps);
    const today = istDay(now);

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

    // The Central Manager's own outstanding requests to campuses.
    const outstanding = await outstandingCampusRequests(db);
    const campusItems = outstanding.slice(0, CARD_LIMIT).map((r) => ({
      id: r.id,
      lab: { id: r.labId, name: r.labName },
      lines: r.lines,
      totalQuantity: r.lines.reduce((n, l) => n + l.quantity, 0),
      createdAt: r.createdAt.toISOString(),
      ageDays: ageDays(now, r.createdAt),
      progress: campusRequestProgress(r),
      partlySent: r.state === 'ACTIONED' && r.shortfallNote !== null,
      responsible: r.responsibleName,
    }));

    const [labs, dayEnd] = await Promise.all([
      listLabSummaries(db, {}, today),
      monitoringService.dayEnd(deps, ctx, { day: today }),
    ]);

    // Exceptions: Closing labs, and Active labs that haven't closed today (IST), as on the Day-End page.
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

    return {
      today,
      overview: {
        requestsWaiting: transferTotal + stockTotal,
        campusRequests: outstanding.length,
      },
      transferRequests: { total: transferTotal, items: transferRequests },
      stockRequests: { total: stockTotal, items: stockRequests },
      campusRequests: { total: outstanding.length, items: campusItems },
      labOperations: { today, closing, notClosedToday, activeLabs: activeRows.length },
    };
  },
};
