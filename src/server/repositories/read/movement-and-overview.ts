/**
 * Read models for shipments, transfer requests, problems, audits, day-end and Home (FR-08 – FR-11,
 * FR-16 – FR-19, FR-22). Read-only. Added in the backend phase at backend-engineer's request (HANDOFF).
 */
import { and, asc, desc, eq, inArray, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type {
  AuditGroup,
  AuditMark,
  CentralRequestState,
  LabLifecycle,
  ProblemSource,
  ShipmentKind,
  ShipmentState,
  TransferRequestState,
} from '@/contracts/domain/enums';
import {
  alerts,
  allocations,
  auditLines,
  audits,
  centralRequestLines,
  centralRequests,
  checklistVersions,
  dayEndRecords,
  historyLines,
  items,
  labs,
  problems,
  shipmentLines,
  shipments,
  transferRequestLines,
  transferRequests,
  users,
} from '@/server/db/schema';
import type { DbExecutor } from '@/server/repositories/types';

type Ref = { id: string; name: string };
const page = (p: { page: number; pageSize: number }) => ({
  limit: p.pageSize,
  offset: (p.page - 1) * p.pageSize,
});
const and_ = (c: (SQL | undefined)[]) => {
  const d = c.filter((x): x is SQL => !!x);
  return d.length ? and(...d) : undefined;
};

/* ---------------- Shipments ---------------- */

/** Matches no row: keeps `inArray` valid when an explicit id list is empty. */
const NO_ID = '00000000-0000-0000-0000-000000000000';

export interface ShipmentFilter {
  kind?: ShipmentKind;
  state?: ShipmentState;
  states?: ShipmentState[];
  labId?: string;
  direction?: 'INCOMING' | 'OUTGOING';
  id?: string;
  /** Movements view (D-029): several shipments or kinds at once. */
  ids?: string[];
  kinds?: ShipmentKind[];
}

export interface ShipmentSummaryRecord {
  id: string;
  kind: ShipmentKind;
  state: ShipmentState;
  fromLab: Ref | null;
  toLab: Ref | null;
  sender: Ref;
  transferRequestId: string | null;
  /** D-030: the Central Manager request a LAB_TO_CENTRAL shipment fulfils. */
  centralRequestId: string | null;
  note: string | null;
  createdById: string;
  lineCount: number;
  units: number;
  unitsReceived: number;
  /** Units accepted / flagged on received lines (D-029 Movements in progress). */
  unitsAccepted: number;
  unitsFlagged: number;
  /** The receiving lab's current Lab Associate (who accepts), if any. */
  receiver: Ref | null;
  itemsSummary: string;
  createdAt: Date;
  shippedAt: Date | null;
  completedAt: Date | null;
  version: number;
}

export async function listShipmentSummaries(
  db: DbExecutor,
  f: ShipmentFilter,
  p: { page: number; pageSize: number },
): Promise<{ rows: ShipmentSummaryRecord[]; total: number }> {
  const fromLab = alias(labs, 'from_lab');
  const toLab = alias(labs, 'to_lab');
  const sender = alias(users, 'sender');
  const receiver = alias(users, 'receiver');
  const labCond = f.labId
    ? f.direction === 'INCOMING'
      ? eq(shipments.toLabId, f.labId)
      : f.direction === 'OUTGOING'
        ? eq(shipments.fromLabId, f.labId)
        : or(eq(shipments.toLabId, f.labId), eq(shipments.fromLabId, f.labId))
    : undefined;
  const rows = await db
    .select({
      s: shipments,
      fromName: fromLab.name,
      toName: toLab.name,
      senderName: sender.name,
      lineCount:
        sql<number>`(select count(*) from shipment_lines l where l.shipment_id = "shipments"."id")`.mapWith(
          Number,
        ),
      units:
        sql<number>`(select coalesce(sum(l.quantity_sent), 0) from shipment_lines l where l.shipment_id = "shipments"."id")`.mapWith(
          Number,
        ),
      unitsReceived:
        sql<number>`(select coalesce(sum(l.quantity_accepted + l.quantity_flagged), 0) from shipment_lines l where l.shipment_id = "shipments"."id" and l.received_at is not null)`.mapWith(
          Number,
        ),
      unitsAccepted:
        sql<number>`(select coalesce(sum(l.quantity_accepted), 0) from shipment_lines l where l.shipment_id = "shipments"."id" and l.received_at is not null)`.mapWith(
          Number,
        ),
      unitsFlagged:
        sql<number>`(select coalesce(sum(l.quantity_flagged), 0) from shipment_lines l where l.shipment_id = "shipments"."id" and l.received_at is not null)`.mapWith(
          Number,
        ),
      receiverId: receiver.id,
      receiverName: receiver.name,
      itemsSummary: sql<string>`(select coalesce(string_agg(l.quantity_sent || ' × ' || i.name, ', ' order by i.name), '') from shipment_lines l join items i on i.id = l.item_id where l.shipment_id = "shipments"."id")`,
      total: sql<number>`count(*) over ()`.mapWith(Number),
    })
    .from(shipments)
    .leftJoin(fromLab, eq(fromLab.id, shipments.fromLabId))
    .leftJoin(toLab, eq(toLab.id, shipments.toLabId))
    .innerJoin(sender, eq(sender.id, shipments.senderId))
    .leftJoin(receiver, eq(receiver.id, toLab.labAssociateId))
    .where(
      and_([
        f.id ? eq(shipments.id, f.id) : undefined,
        f.ids ? inArray(shipments.id, f.ids.length ? f.ids : [NO_ID]) : undefined,
        f.kind ? eq(shipments.kind, f.kind) : undefined,
        f.kinds?.length ? inArray(shipments.kind, f.kinds) : undefined,
        f.state ? eq(shipments.state, f.state) : undefined,
        f.states?.length ? inArray(shipments.state, f.states) : undefined,
        labCond,
      ]),
    )
    .orderBy(desc(shipments.createdAt), desc(shipments.id))
    .limit(page(p).limit)
    .offset(page(p).offset);
  return {
    total: rows[0]?.total ?? 0,
    rows: rows.map((r) => ({
      id: r.s.id,
      kind: r.s.kind,
      state: r.s.state,
      fromLab: r.s.fromLabId ? { id: r.s.fromLabId, name: r.fromName! } : null,
      toLab: r.s.toLabId ? { id: r.s.toLabId, name: r.toName! } : null,
      sender: { id: r.s.senderId, name: r.senderName },
      transferRequestId: r.s.transferRequestId,
      centralRequestId: r.s.centralRequestId,
      note: r.s.note,
      createdById: r.s.createdById,
      lineCount: r.lineCount,
      units: r.units,
      unitsReceived: r.unitsReceived,
      unitsAccepted: r.unitsAccepted,
      unitsFlagged: r.unitsFlagged,
      receiver: r.receiverId && r.receiverName ? { id: r.receiverId, name: r.receiverName } : null,
      itemsSummary: r.itemsSummary,
      createdAt: r.s.createdAt,
      shippedAt: r.s.shippedAt,
      completedAt: r.s.completedAt,
      version: r.s.version,
    })),
  };
}

export async function shipmentLinesWithItems(db: DbExecutor, shipmentId: string) {
  return db
    .select({ line: shipmentLines, itemName: items.name, serialOrTag: items.serialOrTag })
    .from(shipmentLines)
    .innerJoin(items, eq(items.id, shipmentLines.itemId))
    .where(eq(shipmentLines.shipmentId, shipmentId))
    .orderBy(asc(items.name), asc(shipmentLines.id));
}

/* ---------------- Transfer requests ---------------- */

export interface TransferRequestRecord {
  id: string;
  labId: string;
  lab: Ref;
  requestedById: string;
  requestedBy: Ref;
  decidedBy: Ref | null;
  lines: { description: string; itemId: string | null; quantity: number }[];
  reason: string;
  state: TransferRequestState;
  decisionNote: string | null;
  decidedById: string | null;
  decidedAt: Date | null;
  resultingShipmentId: string | null;
  createdAt: Date;
  version: number;
}

export async function listTransferRequests(
  db: DbExecutor,
  f: { state?: TransferRequestState; labId?: string; id?: string },
  p: { page: number; pageSize: number },
): Promise<{ rows: TransferRequestRecord[]; total: number }> {
  const requester = alias(users, 'requester');
  const decider = alias(users, 'decider');
  const rows = await db
    .select({
      r: transferRequests,
      labName: labs.name,
      requesterName: requester.name,
      deciderName: decider.name,
      total: sql<number>`count(*) over ()`.mapWith(Number),
    })
    .from(transferRequests)
    .innerJoin(labs, eq(labs.id, transferRequests.labId))
    .innerJoin(requester, eq(requester.id, transferRequests.requestedById))
    .leftJoin(decider, eq(decider.id, transferRequests.decidedById))
    .where(
      and_([
        f.id ? eq(transferRequests.id, f.id) : undefined,
        f.state ? eq(transferRequests.state, f.state) : undefined,
        f.labId ? eq(transferRequests.labId, f.labId) : undefined,
      ]),
    )
    // Oldest waiting first: the CM decides in the order requests arrived.
    .orderBy(asc(transferRequests.createdAt), asc(transferRequests.id))
    .limit(page(p).limit)
    .offset(page(p).offset);
  const ids = rows.map((r) => r.r.id);
  const lines = ids.length
    ? await db
        .select()
        .from(transferRequestLines)
        .where(inArray(transferRequestLines.transferRequestId, ids))
        .orderBy(asc(transferRequestLines.position))
    : [];
  return {
    total: rows[0]?.total ?? 0,
    rows: rows.map(({ r, labName, requesterName, deciderName }) => ({
      ...r,
      lab: { id: r.labId, name: labName },
      requestedBy: { id: r.requestedById, name: requesterName },
      decidedBy: r.decidedById && deciderName ? { id: r.decidedById, name: deciderName } : null,
      lines: lines
        .filter((l) => l.transferRequestId === r.id)
        .map((l) => ({ description: l.description, itemId: l.itemId, quantity: l.quantity })),
    })),
  };
}

/* ---------------- Request review (D-029) ---------------- */

/** Units With Central Manager in the Central Store (no lab), per item id. */
export async function centralAvailabilityByItem(
  db: DbExecutor,
  itemIds: readonly string[],
): Promise<Map<string, number>> {
  if (!itemIds.length) return new Map();
  const rows = await db
    .select({
      itemId: allocations.itemId,
      units: sql<number>`coalesce(sum(${allocations.quantity}), 0)`.mapWith(Number),
    })
    .from(allocations)
    .where(
      and(
        inArray(allocations.itemId, [...itemIds]),
        eq(allocations.status, 'WITH_CENTRAL_MANAGER'),
        isNull(allocations.labId),
      ),
    )
    .groupBy(allocations.itemId);
  return new Map(rows.map((r) => [r.itemId, r.units]));
}

export interface InLabHolderRecord {
  itemId: string;
  lab: Ref & { lifecycle: LabLifecycle };
  labAssociate: Ref | null;
  quantity: number;
}

/** Campuses holding each item In lab (read-only; never student-held, reserved or moving stock). */
export async function inLabHoldersByItem(
  db: DbExecutor,
  itemIds: readonly string[],
): Promise<InLabHolderRecord[]> {
  if (!itemIds.length) return [];
  const la = alias(users, 'holder_la');
  const rows = await db
    .select({
      itemId: allocations.itemId,
      labId: labs.id,
      labName: labs.name,
      lifecycle: labs.lifecycle,
      laId: la.id,
      laName: la.name,
      quantity: sql<number>`coalesce(sum(${allocations.quantity}), 0)`.mapWith(Number),
    })
    .from(allocations)
    .innerJoin(labs, eq(labs.id, allocations.labId))
    .leftJoin(la, eq(la.id, labs.labAssociateId))
    .where(and(inArray(allocations.itemId, [...itemIds]), eq(allocations.status, 'IN_LAB')))
    .groupBy(allocations.itemId, labs.id, labs.name, labs.lifecycle, la.id, la.name)
    .orderBy(asc(labs.name));
  return rows.map((r) => ({
    itemId: r.itemId,
    lab: { id: r.labId, name: r.labName, lifecycle: r.lifecycle },
    labAssociate: r.laId && r.laName ? { id: r.laId, name: r.laName } : null,
    quantity: r.quantity,
  }));
}

/* ---------------- Problems ---------------- */

export interface ProblemRecord {
  id: string;
  source: ProblemSource;
  lab: Ref | null;
  item: Ref;
  quantity: number;
  reportedBy: Ref;
  reportedAt: Date;
  note: string | null;
  photoId: string | null;
  historyLineId: string;
}

export async function listProblems(
  db: DbExecutor,
  f: { labId?: string; source?: ProblemSource; id?: string },
  p: { page: number; pageSize: number },
): Promise<{ rows: ProblemRecord[]; total: number }> {
  const reporter = alias(users, 'reporter');
  const rows = await db
    .select({
      pr: problems,
      labName: labs.name,
      itemName: items.name,
      reporterName: reporter.name,
      total: sql<number>`count(*) over ()`.mapWith(Number),
    })
    .from(problems)
    .leftJoin(labs, eq(labs.id, problems.labId))
    .innerJoin(items, eq(items.id, problems.itemId))
    .innerJoin(reporter, eq(reporter.id, problems.reportedById))
    .where(
      and_([
        f.id ? eq(problems.id, f.id) : undefined,
        f.labId ? eq(problems.labId, f.labId) : undefined,
        f.source ? eq(problems.source, f.source) : undefined,
      ]),
    )
    .orderBy(desc(problems.reportedAt), desc(problems.id))
    .limit(page(p).limit)
    .offset(page(p).offset);
  return {
    total: rows[0]?.total ?? 0,
    rows: rows.map(({ pr, labName, itemName, reporterName }) => ({
      id: pr.id,
      source: pr.source,
      lab: pr.labId && labName ? { id: pr.labId, name: labName } : null,
      item: { id: pr.itemId, name: itemName },
      quantity: pr.quantity,
      reportedBy: { id: pr.reportedById, name: reporterName },
      reportedAt: pr.reportedAt,
      note: pr.note,
      photoId: pr.photoId,
      historyLineId: pr.historyLineId,
    })),
  };
}

/* ---------------- Audits ---------------- */

export interface AuditSummaryRecord {
  id: string;
  lab: Ref;
  auditDate: string;
  submittedBy: Ref | null;
  submittedAt: Date | null;
  lineCount: number;
  missingCount: number;
}

/** Submitted audits only: the CM sees audit results (FR-16, FR-19). In-progress visibility is Q-46. */
export async function listAuditSummaries(
  db: DbExecutor,
  f: { labId?: string; date?: string; from?: string; to?: string; id?: string },
  p: { page: number; pageSize: number },
): Promise<{ rows: AuditSummaryRecord[]; total: number }> {
  const submitter = alias(users, 'submitter');
  const rows = await db
    .select({
      a: audits,
      labName: labs.name,
      submitterName: submitter.name,
      lineCount:
        sql<number>`(select count(*) from audit_lines l where l.audit_id = "audits"."id")`.mapWith(
          Number,
        ),
      missingCount:
        sql<number>`(select count(*) from audit_lines l where l.audit_id = "audits"."id" and l.mark = 'MISSING')`.mapWith(
          Number,
        ),
      total: sql<number>`count(*) over ()`.mapWith(Number),
    })
    .from(audits)
    .innerJoin(labs, eq(labs.id, audits.labId))
    .leftJoin(submitter, eq(submitter.id, audits.submittedById))
    .where(
      and_([
        isNotNull(audits.submittedAt),
        f.id ? eq(audits.id, f.id) : undefined,
        f.labId ? eq(audits.labId, f.labId) : undefined,
        f.date ? eq(audits.auditDate, f.date) : undefined,
        f.from ? sql`${audits.auditDate} >= ${f.from}` : undefined,
        f.to ? sql`${audits.auditDate} <= ${f.to}` : undefined,
      ]),
    )
    .orderBy(desc(audits.auditDate), desc(audits.submittedAt))
    .limit(page(p).limit)
    .offset(page(p).offset);
  return {
    total: rows[0]?.total ?? 0,
    rows: rows.map(({ a, labName, submitterName, lineCount, missingCount }) => ({
      id: a.id,
      lab: { id: a.labId, name: labName },
      auditDate: a.auditDate,
      submittedBy:
        a.submittedById && submitterName ? { id: a.submittedById, name: submitterName } : null,
      submittedAt: a.submittedAt,
      lineCount,
      missingCount,
    })),
  };
}

export async function auditLinesWithNames(db: DbExecutor, auditId: string) {
  const student = alias(users, 'student');
  const rows = await db
    .select({ l: auditLines, itemName: items.name, studentName: student.name })
    .from(auditLines)
    .innerJoin(items, eq(items.id, auditLines.itemId))
    .leftJoin(student, eq(student.id, auditLines.studentId))
    .where(eq(auditLines.auditId, auditId))
    .orderBy(asc(auditLines.group), asc(items.name), asc(auditLines.id));
  return rows.map(({ l, itemName, studentName }) => ({
    id: l.id,
    itemId: l.itemId,
    itemName,
    quantity: l.quantity,
    group: l.group as AuditGroup,
    student: l.studentId && studentName ? { id: l.studentId, name: studentName } : null,
    mark: l.mark as AuditMark | null,
    photoId: l.photoId,
  }));
}

/* ---------------- Day-end ---------------- */

export async function dayEndRows(db: DbExecutor, day: string, labId?: string) {
  const closer = alias(users, 'closer');
  const rows = await db
    .select({
      lab: { id: labs.id, name: labs.name, lifecycle: labs.lifecycle },
      record: dayEndRecords,
      closerName: closer.name,
      effectiveFrom: checklistVersions.effectiveFrom,
    })
    .from(labs)
    .leftJoin(dayEndRecords, and(eq(dayEndRecords.labId, labs.id), eq(dayEndRecords.day, day)))
    .leftJoin(closer, eq(closer.id, dayEndRecords.closedById))
    .leftJoin(checklistVersions, eq(checklistVersions.id, dayEndRecords.checklistVersionId))
    .where(labId ? eq(labs.id, labId) : undefined)
    .orderBy(asc(labs.name));
  return rows.map((r) => ({
    lab: r.lab as { id: string; name: string; lifecycle: LabLifecycle },
    record: r.record,
    closedByName: r.closerName,
    checklistEffectiveFrom: r.effectiveFrom,
  }));
}

/* ---------------- Home ---------------- */

export async function homeCounts(db: DbExecutor, today: string) {
  const [row] = await db
    .select({
      waitingTransferRequests:
        sql<number>`(select count(*) from ${transferRequests} where ${transferRequests.state} = 'WAITING')`.mapWith(
          Number,
        ),
      flaggedAllocations:
        sql<number>`(select count(*) from ${allocations} where ${allocations.status} = 'FLAGGED')`.mapWith(
          Number,
        ),
      flaggedUnits:
        sql<number>`(select coalesce(sum(${allocations.quantity}), 0) from ${allocations} where ${allocations.status} = 'FLAGGED')`.mapWith(
          Number,
        ),
      labsClosing:
        sql<number>`(select count(*) from ${labs} where ${labs.lifecycle} = 'CLOSING')`.mapWith(
          Number,
        ),
      // Q-09 pending: only Active labs are expected to close their day.
      activeLabsNotClosed:
        sql<number>`(select count(*) from labs lb where lb.lifecycle = 'ACTIVE' and not exists (select 1 from day_end_records d where d.lab_id = lb.id and d.day = ${today}))`.mapWith(
          Number,
        ),
    })
    .from(sql`(select 1) as one`);
  return row!;
}

export async function alertsFor(db: DbExecutor, recipientId: string, limit: number) {
  return db
    .select()
    .from(alerts)
    .where(eq(alerts.recipientId, recipientId))
    .orderBy(desc(alerts.createdAt), desc(alerts.id))
    .limit(limit);
}

/* ---------------- Central Manager requests to campuses (D-030) ---------------- */

export interface CentralRequestRecord {
  id: string;
  lab: Ref & { lifecycle: LabLifecycle };
  /** The campus's current Lab Manager (who prepares), if any. */
  labManager: Ref | null;
  requestedBy: Ref;
  actionedBy: Ref | null;
  reason: string;
  instructions: string | null;
  state: CentralRequestState;
  shortfallNote: string | null;
  actionedAt: Date | null;
  resultingShipmentId: string | null;
  createdAt: Date;
  version: number;
  lines: {
    itemId: string;
    itemName: string;
    serialOrTag: string | null;
    quantity: number;
  }[];
}

export async function listCentralRequests(
  db: DbExecutor,
  f: { labId?: string; state?: CentralRequestState; id?: string },
  p: { page: number; pageSize: number },
): Promise<{ rows: CentralRequestRecord[]; total: number }> {
  const requester = alias(users, 'cr_requester');
  const actioner = alias(users, 'cr_actioner');
  const manager = alias(users, 'cr_manager');
  const rows = await db
    .select({
      r: centralRequests,
      labName: labs.name,
      lifecycle: labs.lifecycle,
      managerId: manager.id,
      managerName: manager.name,
      requesterName: requester.name,
      actionerName: actioner.name,
      total: sql<number>`count(*) over ()`.mapWith(Number),
    })
    .from(centralRequests)
    .innerJoin(labs, eq(labs.id, centralRequests.labId))
    .leftJoin(manager, eq(manager.id, labs.labAssociateId))
    .innerJoin(requester, eq(requester.id, centralRequests.requestedById))
    .leftJoin(actioner, eq(actioner.id, centralRequests.actionedById))
    .where(
      and_([
        f.id ? eq(centralRequests.id, f.id) : undefined,
        f.labId ? eq(centralRequests.labId, f.labId) : undefined,
        f.state ? eq(centralRequests.state, f.state) : undefined,
      ]),
    )
    .orderBy(desc(centralRequests.createdAt), desc(centralRequests.id))
    .limit(page(p).limit)
    .offset(page(p).offset);
  const ids = rows.map((r) => r.r.id);
  const lines = ids.length
    ? await db
        .select({
          requestId: centralRequestLines.centralRequestId,
          itemId: centralRequestLines.itemId,
          itemName: items.name,
          serialOrTag: items.serialOrTag,
          quantity: centralRequestLines.quantity,
        })
        .from(centralRequestLines)
        .innerJoin(items, eq(items.id, centralRequestLines.itemId))
        .where(inArray(centralRequestLines.centralRequestId, ids))
        .orderBy(asc(items.name), asc(centralRequestLines.id))
    : [];
  return {
    total: rows[0]?.total ?? 0,
    rows: rows.map((x) => ({
      id: x.r.id,
      lab: { id: x.r.labId, name: x.labName, lifecycle: x.lifecycle },
      labManager: x.managerId && x.managerName ? { id: x.managerId, name: x.managerName } : null,
      requestedBy: { id: x.r.requestedById, name: x.requesterName },
      actionedBy:
        x.r.actionedById && x.actionerName ? { id: x.r.actionedById, name: x.actionerName } : null,
      reason: x.r.reason,
      instructions: x.r.instructions,
      state: x.r.state,
      shortfallNote: x.r.shortfallNote,
      actionedAt: x.r.actionedAt,
      resultingShipmentId: x.r.resultingShipmentId,
      createdAt: x.r.createdAt,
      version: x.r.version,
      lines: lines
        .filter((l) => l.requestId === x.r.id)
        .map(({ itemId, itemName, serialOrTag, quantity }) => ({
          itemId,
          itemName,
          serialOrTag,
          quantity,
        })),
    })),
  };
}

export interface InLabAllocationRecord {
  allocationId: string;
  version: number;
  itemId: string;
  itemName: string;
  serialOrTag: string | null;
  unitCostPaise: number;
  quantity: number;
}

/**
 * Stock In lab at one campus (never student-held, reserved or moving stock), one row per allocation.
 * Optionally only for some items (a Central Manager request's lines).
 */
export async function inLabAllocationsAtLab(
  db: DbExecutor,
  labId: string,
  itemIds?: readonly string[],
): Promise<InLabAllocationRecord[]> {
  if (itemIds && !itemIds.length) return [];
  const rows = await db
    .select({
      allocationId: allocations.id,
      version: allocations.version,
      itemId: allocations.itemId,
      itemName: items.name,
      serialOrTag: items.serialOrTag,
      unitCostPaise: items.unitCostPaise,
      quantity: allocations.quantity,
    })
    .from(allocations)
    .innerJoin(items, eq(items.id, allocations.itemId))
    .where(
      and_([
        eq(allocations.labId, labId),
        eq(allocations.status, 'IN_LAB'),
        itemIds ? inArray(allocations.itemId, [...itemIds]) : undefined,
      ]),
    )
    .orderBy(asc(items.name), asc(items.serialOrTag), asc(allocations.id));
  return rows;
}

/** Items a Lab Manager can ask for (FR-10): every item name in the catalogue, bulk items with their id. */
export async function requestCatalogue(
  db: DbExecutor,
): Promise<{ itemId: string | null; name: string; serialized: boolean }[]> {
  const rows = await db
    .select({ id: items.id, name: items.name, serialOrTag: items.serialOrTag })
    .from(items)
    .orderBy(asc(items.name), asc(items.id));
  const byName = new Map<string, { itemId: string | null; name: string; serialized: boolean }>();
  for (const r of rows) {
    const k = r.name.trim().toLowerCase();
    const existing = byName.get(k);
    if (!existing)
      byName.set(k, {
        itemId: r.serialOrTag ? null : r.id,
        name: r.name,
        serialized: !!r.serialOrTag,
      });
    else if (existing.itemId && existing.itemId !== r.id) existing.itemId = null;
  }
  return [...byName.values()];
}

/** Shipments waiting for the Central Manager in Incoming: hand-backs and campus shipments to the Central Store. */
export async function countIncomingForCentral(db: DbExecutor): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(shipments)
    .where(
      and(
        eq(shipments.state, 'IN_TRANSIT'),
        inArray(shipments.kind, ['LAB_HANDBACK', 'LAB_TO_CENTRAL']),
      ),
    );
  return row?.n ?? 0;
}

/** Permanent history lines of one shipment (newest first), with people's names. Read-only. */
export async function shipmentHistory(db: DbExecutor, shipmentId: string, limit = 500) {
  const actor = alias(users, 'sh_actor');
  const fromR = alias(users, 'sh_from');
  const toR = alias(users, 'sh_to');
  const rows = await db
    .select({
      line: historyLines,
      itemName: items.name,
      actorName: actor.name,
      fromName: fromR.name,
      toName: toR.name,
    })
    .from(historyLines)
    .innerJoin(items, eq(items.id, historyLines.itemId))
    .innerJoin(actor, eq(actor.id, historyLines.actorId))
    .leftJoin(fromR, eq(fromR.id, historyLines.fromResponsibleId))
    .leftJoin(toR, eq(toR.id, historyLines.toResponsibleId))
    .where(eq(historyLines.shipmentId, shipmentId))
    .orderBy(desc(historyLines.occurredAt), desc(historyLines.id))
    .limit(limit);
  return rows.map(({ line, itemName, actorName, fromName, toName }) => ({
    ...line,
    itemName,
    actor: { id: line.actorId, name: actorName },
    ...(line.fromResponsibleId && fromName
      ? { fromResponsible: { id: line.fromResponsibleId, name: fromName } }
      : {}),
    ...(line.toResponsibleId && toName
      ? { toResponsible: { id: line.toResponsibleId, name: toName } }
      : {}),
  }));
}
