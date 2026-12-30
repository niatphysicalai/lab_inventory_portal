/**
 * Central Manager monitoring reads (FR-19, FR-21, FR-22, FR-16 results, FR-17 day-end, §9 alerts).
 * Read-only: nothing here changes data. Pages refresh on load; there are no live updates (§2).
 */
import type { AuthContext } from '@/contracts/auth/context';
import { z } from 'zod';
import { AuditListQuery as BaseAuditListQuery, DayEndQuery } from '@/contracts/api/audit';
import { ProblemListQuery } from '@/contracts/api/overview';
import { INVENTORY_STATUSES, type InventoryStatus } from '@/contracts/domain/enums';
import { istDay } from '@/domain/time';
import {
  labsRepository,
  shipmentsRepository,
  transferRequestsRepository,
  usersRepository,
} from '@/server/repositories';
import {
  alertsFor,
  closureState,
  listTransferRequests,
  auditLinesWithNames,
  dayEndRows,
  listAuditSummaries,
  listHistory,
  listLabSummaries,
  listProblems,
  listStockRows,
  unitsByStatus,
  type AuditSummaryRecord,
} from '@/server/repositories/read';
import {
  actorOf,
  nowOf,
  requirePermission,
  type ServiceDeps,
} from '@/server/services/shared/context';
import { forbidden } from '@/server/services/shared/errors';
import { inLabScope } from '@/domain/inventory/transitions';
import { iso, isoRequired, parseInput, toList } from '@/server/services/shared/mappers';
import {
  dayEndChecklistRows,
  listSubmittedAudits,
} from '@/server/repositories/read/audits-day-end';
import type { DbExecutor } from '@/server/repositories/types';

/** Audits page filters: the contract's lab and date range, plus "only audits with missing items" (D-029). */
const AuditListQuery = BaseAuditListQuery.extend({
  missing: z
    .enum(['1', 'true'])
    .optional()
    .transform((v) => v !== undefined),
});

const ALERT_MESSAGE: Record<string, string> = {
  SHIPMENT_SENT: 'Items are on the way to your lab.',
  FLAGGED_ON_RECEIPT: 'Items were flagged as missing or damaged on receipt.',
  TRANSFER_REQUESTED: 'A Lab Manager asked for a transfer.',
  TRANSFER_STARTED: 'A transfer was started. Pack and ship the items.',
  TRANSFER_SHIPPED: 'Transferred items are on the way to your lab.',
  LAB_DEACTIVATION_STARTED: 'Your lab is closing. Ship every item back to the Central Manager.',
  HANDBACK_SHIPPED: 'A closing lab shipped items back to you.',
};

const ALERT_HREF: Record<string, string> = {
  FLAGGED_ON_RECEIPT: '/cm/problems?source=FLAGGED_ON_RECEIPT',
  TRANSFER_REQUESTED: '/cm/requests',
  HANDBACK_SHIPPED: '/cm/incoming',
};

async function alertLab(db: DbExecutor, subjectType: string, subjectId: string) {
  if (subjectType === 'lab') return (await labsRepository.findById(db, subjectId)) ?? null;
  if (subjectType === 'shipment') {
    const s = await shipmentsRepository.findById(db, subjectId);
    const labId = s?.shipment.fromLabId ?? s?.shipment.toLabId;
    return labId ? ((await labsRepository.findById(db, labId)) ?? null) : null;
  }
  if (subjectType === 'transferRequest') {
    const r = await transferRequestsRepository.findById(db, subjectId);
    return r ? ((await labsRepository.findById(db, r.request.labId)) ?? null) : null;
  }
  if (subjectType === 'problem') {
    const { rows } = await listProblems(db, { id: subjectId }, { page: 1, pageSize: 1 });
    const p = rows[0];
    return p?.lab ? { id: p.lab.id, name: p.lab.name } : null;
  }
  return null;
}

const auditSummaryView = (a: AuditSummaryRecord) => ({
  id: a.id,
  lab: a.lab,
  auditDate: a.auditDate,
  submittedBy: a.submittedBy,
  submittedAt: iso(a.submittedAt),
  lineCount: a.lineCount,
  missingCount: a.missingCount,
});

export const monitoringService = {
  /** FR-19 Home: pending work with counts, plus the latest alerts. */
  async home(deps: ServiceDeps, ctx: AuthContext) {
    requirePermission(ctx, 'home.read');
    // This is the Central Manager's Home (campus-wide counts). Other roles' Home screens come in their
    // milestones and must show only their own work.
    if (ctx.role !== 'CENTRAL_MANAGER') throw forbidden();
    const now = nowOf(deps);
    const today = istDay(now);
    const db = deps.db;
    // Pending work as designed (S-01): links and one-line context match the approved screens.
    const [waiting, flagged, labs, days] = [
      (await listTransferRequests(db, { state: 'WAITING' }, { page: 1, pageSize: 100 })).rows,
      (await listStockRows(db, { statuses: ['FLAGGED'] }, { page: 1, pageSize: 1000 })).rows,
      await listLabSummaries(db, {}, today),
      await dayEndRows(db, today),
    ];
    const labName = new Map(labs.map((l) => [l.id, l.name]));
    const names = (ids: (string | null | undefined)[], max = 3) => {
      const list = [
        ...new Set(ids.map((id) => (id ? labName.get(id) : undefined)).filter(Boolean)),
      ] as string[];
      return list.length > max
        ? `${list.slice(0, max).join(', ')} and ${list.length - max} more`
        : list.join(', ');
    };
    const oldest = waiting[0];
    const daysWaiting = oldest
      ? Math.floor((now.getTime() - oldest.createdAt.getTime()) / 86_400_000)
      : 0;
    const closing = labs.filter((l) => l.lifecycle === 'CLOSING');
    const closingDetails: string[] = [];
    for (const l of closing) {
      const state = await closureState(db, l.id);
      const inLab = state.heldByStatus.IN_LAB ?? 0;
      const back = state.heldByStatus.IN_TRANSIT ?? 0; // hand-backs on their way to the CM
      closingDetails.push(
        `${l.name}: ${inLab} ${inLab === 1 ? 'item' : 'items'} still to be shipped back, ${back} waiting for your acceptance`,
      );
    }
    const active = labs.filter((l) => l.lifecycle === 'ACTIVE');
    const closedToday = new Set(days.filter((d) => d.record).map((d) => d.lab.id));
    const notClosed = active.filter((l) => !closedToday.has(l.id));
    const pending = [
      {
        kind: 'TRANSFER_REQUESTS_TO_DECIDE' as const,
        count: waiting.length,
        href: '/cm/requests',
        detail: waiting.length
          ? `Oldest waiting ${daysWaiting === 0 ? 'since today' : `${daysWaiting} ${daysWaiting === 1 ? 'day' : 'days'}`} · ${names(waiting.map((r) => r.labId))}`
          : 'None',
      },
      {
        kind: 'FLAGGED_ITEMS' as const,
        count: flagged.length,
        href: '/cm/problems?source=FLAGGED_ON_RECEIPT',
        detail: flagged.length
          ? `${flagged.reduce((n, a) => n + a.quantity, 0)} units · ${names(flagged.map((a) => a.lab?.id))}`
          : 'None',
      },
      {
        kind: 'LABS_CLOSING' as const,
        count: closing.length,
        href: closing.length === 1 ? `/cm/labs/${closing[0]!.id}` : '/cm/labs?lifecycle=CLOSING',
        detail: closing.length ? closingDetails.join(' · ') : 'None',
      },
      {
        // Q-09 pending: only Active labs are expected to close their day (IST).
        kind: 'LABS_NOT_CLOSED_DAY' as const,
        count: notClosed.length,
        href: '/cm/day-end?status=open',
        detail: `${notClosed.length} of ${active.length} active labs · ${names(notClosed.map((l) => l.id))}`,
      },
    ];
    const rows = await alertsFor(deps.db, ctx.userId, 10);
    const alerts = [];
    for (const a of rows) {
      const lab = await alertLab(deps.db, a.subjectType, a.subjectId);
      alerts.push({
        id: a.id,
        type: a.type,
        subjectType: a.subjectType,
        subjectId: a.subjectId,
        createdAt: isoRequired(a.createdAt),
        href: ALERT_HREF[a.type] ?? (lab ? `/cm/labs/${lab.id}` : '/cm'),
        message: ALERT_MESSAGE[a.type] ?? 'Something changed.',
        labName: lab?.name ?? null,
      });
    }
    return { pending, alerts };
  },

  /** Campus stock overview: units per status, overall and per lab. */
  async stockOverview(deps: ServiceDeps, ctx: AuthContext) {
    requirePermission(ctx, 'stock.readAll');
    const totals = await unitsByStatus(deps.db);
    const byStatus = Object.fromEntries(
      INVENTORY_STATUSES.map((s) => [s, totals[s] ?? 0]),
    ) as Record<InventoryStatus, number>;
    const labs = await listLabSummaries(deps.db, {}, istDay(nowOf(deps)));
    return {
      byStatus,
      totalUnits: Object.values(byStatus).reduce((a, b) => a + b, 0),
      labs: labs.map((l) => ({
        id: l.id,
        name: l.name,
        lifecycle: l.lifecycle,
        unitsHeld: l.itemCount,
      })),
    };
  },

  /** FR-22 Problems (read-only; resolution is Q-02 / Q-31). */
  async problems(deps: ServiceDeps, ctx: AuthContext, query: unknown) {
    requirePermission(ctx, 'problems.read');
    const q = parseInput(ProblemListQuery, query ?? {});
    const { rows, total } = await listProblems(deps.db, q, q);
    return toList(
      rows.map((p) => ({
        id: p.id,
        source: p.source,
        lab: p.lab,
        item: p.item,
        quantity: p.quantity,
        reportedBy: p.reportedBy,
        reportedAt: isoRequired(p.reportedAt),
        note: p.note,
        // Opens the item with the problem's history entry highlighted (design S-09).
        itemHistoryHref: `/cm/items/${p.item.id}?entry=${p.historyLineId}#history`,
      })),
      total,
      q,
    );
  },

  /** FR-16 audit results (submitted audits). */
  async audits(deps: ServiceDeps, ctx: AuthContext, query: unknown) {
    requirePermission(ctx, 'audit.read');
    const q = parseInput(AuditListQuery, query ?? {});
    const actor = actorOf(ctx);
    if (actor.labIds !== 'ALL') {
      const own = actor.labIds;
      if (q.labId && !own.includes(q.labId)) return toList([], 0, q);
      if (!q.labId) {
        if (own.length !== 1) return toList([], 0, q);
        q.labId = own[0];
      }
    }
    const { rows, total } = await listSubmittedAudits(
      deps.db,
      { labId: q.labId, from: q.date ?? q.from, to: q.date ?? q.to, missingOnly: q.missing },
      q,
    );
    return toList(rows.map(auditSummaryView), total, q);
  },

  async audit(deps: ServiceDeps, ctx: AuthContext, id: string) {
    requirePermission(ctx, 'audit.read');
    const { rows } = await listAuditSummaries(deps.db, { id }, { page: 1, pageSize: 1 });
    if (!rows[0] || !inLabScope(actorOf(ctx), rows[0].lab.id)) return null;
    const lines = await auditLinesWithNames(deps.db, id);
    // photoUrl is resolved by the photo storage adapter (integration, TD-03); the id is returned here.
    return { ...auditSummaryView(rows[0]), lines: lines.map((l) => ({ ...l, photoUrl: null })) };
  },

  /**
   * FR-17 / FR-19: which labs closed the given IST day. A lab closed the day only if a day-end record exists
   * (it keeps the checklist version it used). Deactivated labs are left out. Each closed row carries the
   * historical checklist (version in force for that record) with what was ticked.
   */
  async dayEnd(deps: ServiceDeps, ctx: AuthContext, query: unknown) {
    requirePermission(ctx, 'dayEnd.read');
    const q = parseInput(DayEndQuery, query ?? {});
    const rows = await dayEndChecklistRows(deps.db, q.day, q.labId);
    return rows.map((r) => ({
      lab: r.lab,
      closed: !!r.record,
      answers: r.answers,
      ...(r.record
        ? {
            record: {
              id: r.record.id,
              labId: r.record.labId,
              day: r.record.day,
              checklistVersionId: r.record.checklistVersionId,
              tickedItemIds: r.record.tickedItemIds,
              closedById: r.record.closedById,
              closedAt: isoRequired(r.record.closedAt),
              closedByName: r.closedByName ?? '',
              checklistEffectiveFrom: r.checklistEffectiveFrom ?? '',
            },
          }
        : {}),
    }));
  },

  /** A student's current holdings and history (FR-21 student log, CA-08; visible fields pending Q-43). */
  async studentLog(deps: ServiceDeps, ctx: AuthContext, studentId: string) {
    requirePermission(ctx, 'studentLog.read');
    const student = await usersRepository.findById(deps.db, studentId);
    if (!student || student.role !== 'STUDENT') return null;
    const labs = await listLabSummaries(deps.db, {}, istDay(nowOf(deps)));
    const lab = labs.find(
      (l) =>
        !!l.collegeKey &&
        !!student.collegeId &&
        l.collegeKey.toLowerCase() === student.collegeId.toLowerCase(),
    );
    // Scope (D-014): a student sees only themself; lab staff only students of their own labs.
    if (ctx.role === 'STUDENT' && ctx.userId !== studentId) return null;
    if (ctx.role !== 'STUDENT' && !inLabScope(actorOf(ctx), lab?.id)) return null;
    const holding = await listStockRows(deps.db, { studentId }, { page: 1, pageSize: 500 });
    const history = await listHistory(deps.db, { personId: studentId }, 500);
    return {
      student: {
        id: student.id,
        name: student.name,
        studentId: student.niatId ?? student.studentId,
        phone: student.phone ?? null,
        collegeName: student.collegeName,
        lab: lab ? { id: lab.id, name: lab.name } : null,
      },
      holding: holding.rows,
      history: history.map((h) => ({
        ...h,
        occurredAt: isoRequired(h.occurredAt),
      })),
    };
  },
};
