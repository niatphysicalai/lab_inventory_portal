/**
 * Lab Manager Home summary and sidebar counts (D-030). Read-only, scoped to ONE lab taken from the context.
 *
 * Each pending-work kind has ONE count query and ONE row query that share a single `where` definition, so the
 * Home card total and the sidebar badge can never disagree (`navCounts` reuses the same count functions).
 * No analytics, no data from other labs, no Central Manager data beyond the requests addressed to this lab.
 *
 * Definitions (also documented in src/data-access/lm/home-views.ts):
 * - handover : student requests APPROVED at this lab that still have units Reserved for student here.
 * - incoming : shipments In transit with to_lab = this lab (Central Store sends and lab transfers).
 * - requests : central_requests WAITING for this lab.
 * - toShip   : shipments RESERVED with from_lab = this lab (LAB_TO_LAB and LAB_TO_CENTRAL).
 * - returns  : allocations Returned at this lab.
 * - day-end  : checklist in force today + today's day_end_records row for this lab (closed only if it exists).
 */
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { AuthContext } from '@/contracts/auth/context';
import type {
  CentralRequestRow,
  DayEndProgress,
  IncomingRow,
  LmHomeSummary,
  LmNavCounts,
  PendingHandoverRow,
  ReturnRow,
  ToShipRow,
} from '@/data-access/lm/home-views';
import { istDay } from '@/domain/time';
import {
  allocations,
  centralRequestLines,
  centralRequests,
  dayEndRecords,
  items,
  labs,
  shipmentLines,
  shipments,
  studentRequests,
  users,
} from '@/server/db/schema';
import { checklistsRepository } from '@/server/repositories';
import type { DbExecutor } from '@/server/repositories/types';
import { labIdOf } from '@/server/services/lm/lm-scope';
import { nowOf, requirePermission, type ServiceDeps } from '@/server/services/shared/context';
import { notFound } from '@/server/services/shared/errors';

/** Rows shown on a Home card (the full list lives on the page the card links to). */
export const HOME_CARD_ROWS = 4;
const CENTRAL_STORE = 'Central Store';

const iso = (d: Date | null) => (d ? d.toISOString() : null);

/* ---------- shared where-definitions ---------- */

const handoverWhere = (labId: string) =>
  and(
    eq(studentRequests.labId, labId),
    eq(studentRequests.status, 'APPROVED'),
    eq(allocations.status, 'RESERVED_FOR_STUDENT'),
    eq(allocations.labId, labId),
  );
const incomingWhere = (labId: string) =>
  and(eq(shipments.state, 'IN_TRANSIT'), eq(shipments.toLabId, labId));
const requestsWhere = (labId: string) =>
  and(eq(centralRequests.labId, labId), eq(centralRequests.state, 'WAITING'));
const toShipWhere = (labId: string) =>
  and(eq(shipments.state, 'RESERVED'), eq(shipments.fromLabId, labId));
const returnsWhere = (labId: string) =>
  and(eq(allocations.status, 'RETURNED'), eq(allocations.labId, labId));

/* ---------- counts (used by Home and by the sidebar badges) ---------- */

const n = sql<number>`count(*)`.mapWith(Number);

async function countHandover(db: DbExecutor, labId: string): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`count(distinct ${studentRequests.id})`.mapWith(Number) })
    .from(studentRequests)
    .innerJoin(allocations, eq(allocations.studentRequestId, studentRequests.id))
    .where(handoverWhere(labId));
  return r?.n ?? 0;
}
async function countIncoming(db: DbExecutor, labId: string): Promise<number> {
  const [r] = await db.select({ n }).from(shipments).where(incomingWhere(labId));
  return r?.n ?? 0;
}
async function countRequests(db: DbExecutor, labId: string): Promise<number> {
  const [r] = await db.select({ n }).from(centralRequests).where(requestsWhere(labId));
  return r?.n ?? 0;
}
async function countToShip(db: DbExecutor, labId: string): Promise<number> {
  const [r] = await db.select({ n }).from(shipments).where(toShipWhere(labId));
  return r?.n ?? 0;
}
async function countReturns(db: DbExecutor, labId: string): Promise<number> {
  const [r] = await db.select({ n }).from(allocations).where(returnsWhere(labId));
  return r?.n ?? 0;
}

/* ---------- rows ---------- */

async function handoverRows(db: DbExecutor, labId: string): Promise<PendingHandoverRow[]> {
  const student = alias(users, 'student');
  const instructor = alias(users, 'instructor');
  const rows = await db
    .select({
      requestId: studentRequests.id,
      studentName: student.name,
      itemName: items.name,
      quantity: sql<number>`sum(${allocations.quantity})`.mapWith(Number),
      approvedAt: studentRequests.decidedAt,
      approvedByName: instructor.name,
    })
    .from(studentRequests)
    .innerJoin(allocations, eq(allocations.studentRequestId, studentRequests.id))
    .innerJoin(items, eq(items.id, studentRequests.itemId))
    .innerJoin(student, eq(student.id, studentRequests.studentId))
    .leftJoin(instructor, eq(instructor.id, studentRequests.instructorId))
    .where(handoverWhere(labId))
    .groupBy(studentRequests.id, student.name, items.name, instructor.name)
    .orderBy(asc(studentRequests.decidedAt), asc(studentRequests.id))
    .limit(HOME_CARD_ROWS);
  return rows.map((r) => ({ ...r, approvedAt: iso(r.approvedAt) }));
}

/** "Robot x 2, Laptop x 1" for a shipment's lines (first three, then "and N more"). */
function summarise(lines: { name: string; qty: number }[]): string {
  const shown = lines.slice(0, 3).map((l) => `${l.name} × ${l.qty}`);
  const more = lines.length - shown.length;
  return more > 0 ? `${shown.join(', ')} and ${more} more` : shown.join(', ');
}

async function shipmentContents(db: DbExecutor, ids: string[]) {
  const bySh = new Map<string, { name: string; qty: number }[]>();
  if (!ids.length) return bySh;
  const rows = await db
    .select({
      shipmentId: shipmentLines.shipmentId,
      name: items.name,
      qty: shipmentLines.quantitySent,
    })
    .from(shipmentLines)
    .innerJoin(items, eq(items.id, shipmentLines.itemId))
    .where(inArray(shipmentLines.shipmentId, ids))
    .orderBy(asc(items.name));
  for (const r of rows) bySh.set(r.shipmentId, [...(bySh.get(r.shipmentId) ?? []), r]);
  return bySh;
}

async function incomingRows(db: DbExecutor, labId: string): Promise<IncomingRow[]> {
  const from = alias(labs, 'from_lab');
  const rows = await db
    .select({ id: shipments.id, from: from.name, shippedAt: shipments.shippedAt })
    .from(shipments)
    .leftJoin(from, eq(from.id, shipments.fromLabId))
    .where(incomingWhere(labId))
    .orderBy(asc(shipments.shippedAt), asc(shipments.id))
    .limit(HOME_CARD_ROWS);
  const contents = await shipmentContents(
    db,
    rows.map((r) => r.id),
  );
  return rows.map((r) => {
    const lines = contents.get(r.id) ?? [];
    return {
      shipmentId: r.id,
      from: r.from ?? CENTRAL_STORE,
      units: lines.reduce((s, l) => s + l.qty, 0),
      itemsSummary: summarise(lines),
      shippedAt: iso(r.shippedAt),
    };
  });
}

async function toShipRows(db: DbExecutor, labId: string): Promise<ToShipRow[]> {
  const to = alias(labs, 'to_lab');
  const rows = await db
    .select({ id: shipments.id, to: to.name, createdAt: shipments.createdAt })
    .from(shipments)
    .leftJoin(to, eq(to.id, shipments.toLabId))
    .where(toShipWhere(labId))
    .orderBy(asc(shipments.createdAt), asc(shipments.id))
    .limit(HOME_CARD_ROWS);
  const contents = await shipmentContents(
    db,
    rows.map((r) => r.id),
  );
  return rows.map((r) => {
    const lines = contents.get(r.id) ?? [];
    return {
      shipmentId: r.id,
      to: r.to ?? CENTRAL_STORE,
      units: lines.reduce((s, l) => s + l.qty, 0),
      itemsSummary: summarise(lines),
      createdAt: r.createdAt.toISOString(),
    };
  });
}

async function requestRows(db: DbExecutor, labId: string): Promise<CentralRequestRow[]> {
  const rows = await db
    .select({
      id: centralRequests.id,
      by: users.name,
      reason: centralRequests.reason,
      createdAt: centralRequests.createdAt,
    })
    .from(centralRequests)
    .innerJoin(users, eq(users.id, centralRequests.requestedById))
    .where(requestsWhere(labId))
    .orderBy(asc(centralRequests.createdAt), asc(centralRequests.id))
    .limit(HOME_CARD_ROWS);
  const ids = rows.map((r) => r.id);
  const lines = ids.length
    ? await db
        .select({
          requestId: centralRequestLines.centralRequestId,
          name: items.name,
          qty: centralRequestLines.quantity,
        })
        .from(centralRequestLines)
        .innerJoin(items, eq(items.id, centralRequestLines.itemId))
        .where(inArray(centralRequestLines.centralRequestId, ids))
        .orderBy(asc(items.name))
    : [];
  return rows.map((r) => {
    const mine = lines.filter((l) => l.requestId === r.id);
    return {
      requestId: r.id,
      requestedByName: r.by,
      reason: r.reason,
      units: mine.reduce((s, l) => s + l.qty, 0),
      itemsSummary: summarise(mine),
      createdAt: r.createdAt.toISOString(),
    };
  });
}

async function returnRows(db: DbExecutor, labId: string): Promise<ReturnRow[]> {
  const student = alias(users, 'student');
  const rows = await db
    .select({
      allocationId: allocations.id,
      studentName: student.name,
      itemName: items.name,
      quantity: allocations.quantity,
    })
    .from(allocations)
    .innerJoin(items, eq(items.id, allocations.itemId))
    .innerJoin(student, eq(student.id, allocations.studentId))
    .where(returnsWhere(labId))
    .orderBy(asc(allocations.updatedAt), asc(allocations.id))
    .limit(HOME_CARD_ROWS);
  return rows;
}

async function dayEndProgress(
  db: DbExecutor,
  labId: string,
  today: string,
): Promise<DayEndProgress> {
  const checklist = await checklistsRepository.effectiveOn(db, today);
  const [record] = await db
    .select({ closedAt: dayEndRecords.closedAt })
    .from(dayEndRecords)
    .where(and(eq(dayEndRecords.labId, labId), eq(dayEndRecords.day, today)))
    .orderBy(desc(dayEndRecords.closedAt))
    .limit(1);
  const total = checklist?.items.length ?? 0;
  return {
    total,
    done: record ? total : 0,
    closed: Boolean(record),
    closedAt: iso(record?.closedAt ?? null),
  };
}

export const lmHomeService = {
  /** Everything the Lab Manager Home shows, for the lab in the session. */
  async summary(deps: ServiceDeps, ctx: AuthContext): Promise<LmHomeSummary> {
    requirePermission(ctx, 'home.read');
    const labId = labIdOf(ctx);
    const db = deps.db;
    const today = istDay(nowOf(deps));
    const [lab] = await db
      .select({ id: labs.id, name: labs.name, lifecycle: labs.lifecycle })
      .from(labs)
      .where(eq(labs.id, labId));
    if (!lab) throw notFound('this lab');
    const [
      handoverTotal,
      handover,
      incomingTotal,
      incoming,
      requestsTotal,
      requests,
      toShipTotal,
      toShip,
      returnsTotal,
      returns,
      dayEnd,
    ] = await Promise.all([
      countHandover(db, labId),
      handoverRows(db, labId),
      countIncoming(db, labId),
      incomingRows(db, labId),
      countRequests(db, labId),
      requestRows(db, labId),
      countToShip(db, labId),
      toShipRows(db, labId),
      countReturns(db, labId),
      returnRows(db, labId),
      dayEndProgress(db, labId, today),
    ]);
    return {
      today,
      lab,
      handover: { total: handoverTotal, rows: handover },
      incoming: { total: incomingTotal, rows: incoming },
      requests: { total: requestsTotal, rows: requests },
      toShip: { total: toShipTotal, rows: toShip },
      returns: { total: returnsTotal, rows: returns },
      dayEnd,
      tasksWaiting: handoverTotal + incomingTotal + requestsTotal + toShipTotal + returnsTotal,
    };
  },

  /** Sidebar badge counts. Same count functions as `summary`, so the badges always match Home. */
  async navCounts(deps: ServiceDeps, ctx: AuthContext): Promise<LmNavCounts> {
    requirePermission(ctx, 'home.read');
    const labId = labIdOf(ctx);
    const [incoming, requests, toShip, handover, returns] = await Promise.all([
      countIncoming(deps.db, labId),
      countRequests(deps.db, labId),
      countToShip(deps.db, labId),
      countHandover(deps.db, labId),
      countReturns(deps.db, labId),
    ]);
    return { incoming, requests, toShip, handover, returns };
  },
};
