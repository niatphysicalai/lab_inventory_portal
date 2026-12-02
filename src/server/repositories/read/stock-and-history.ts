/**
 * Read models for stock, holders and history (FR-07, FR-20, FR-21). Read-only queries; no business rules.
 * Added in the backend phase at backend-engineer's request (see docs/HANDOFF.md).
 */
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { InventoryStatus, Role } from '@/contracts/domain/enums';
import { allocations, historyLines, items, labs, users } from '@/server/db/schema';
import type { DbExecutor } from '@/server/repositories/types';

export interface StockFilter {
  q?: string;
  labId?: string;
  statuses?: InventoryStatus[];
  holderId?: string;
  /** Only the central store (With Central Manager). */
  central?: boolean;
  itemId?: string;
  /** Only stock involving this student (held, being returned, handed over or reserved). */
  studentId?: string;
}

export interface StockRowRecord {
  allocationId: string;
  itemId: string;
  name: string;
  serialOrTag: string | null;
  quantity: number;
  status: InventoryStatus;
  lab: { id: string; name: string } | null;
  responsible: { id: string; name: string; role: Role };
  version: number;
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

function stockWhere(f: StockFilter): SQL | undefined {
  const conditions: (SQL | undefined)[] = [];
  if (f.q) {
    const pattern = `%${escapeLike(f.q)}%`;
    conditions.push(or(ilike(items.name, pattern), ilike(items.serialOrTag, pattern)));
  }
  if (f.labId)
    conditions.push(or(eq(allocations.labId, f.labId), eq(allocations.destinationLabId, f.labId)));
  if (f.statuses?.length) conditions.push(inArray(allocations.status, f.statuses));
  if (f.holderId) conditions.push(eq(allocations.responsibleUserId, f.holderId));
  if (f.central) conditions.push(eq(allocations.status, 'WITH_CENTRAL_MANAGER'));
  if (f.itemId) conditions.push(eq(allocations.itemId, f.itemId));
  if (f.studentId) conditions.push(eq(allocations.studentId, f.studentId));
  const defined = conditions.filter((c): c is SQL => !!c);
  return defined.length ? and(...defined) : undefined;
}

export async function listStockRows(
  db: DbExecutor,
  filter: StockFilter,
  page: { page: number; pageSize: number },
): Promise<{ rows: StockRowRecord[]; total: number }> {
  const responsible = alias(users, 'responsible');
  const shownLab = alias(labs, 'shown_lab');
  const rows = await db
    .select({
      allocationId: allocations.id,
      itemId: items.id,
      name: items.name,
      serialOrTag: items.serialOrTag,
      quantity: allocations.quantity,
      status: allocations.status,
      labId: shownLab.id,
      labName: shownLab.name,
      responsibleId: responsible.id,
      responsibleName: responsible.name,
      responsibleRole: responsible.role,
      version: allocations.version,
      total: sql<number>`count(*) over ()`.mapWith(Number),
    })
    .from(allocations)
    .innerJoin(items, eq(items.id, allocations.itemId))
    .innerJoin(responsible, eq(responsible.id, allocations.responsibleUserId))
    // Q-34: In transit / Flagged rows show the lab they come from, else the lab they are going to.
    .leftJoin(
      shownLab,
      sql`${shownLab.id} = coalesce(${allocations.labId}, ${allocations.destinationLabId})`,
    )
    .where(stockWhere(filter))
    .orderBy(asc(items.name), asc(allocations.id))
    .limit(page.pageSize)
    .offset((page.page - 1) * page.pageSize);
  return {
    total: rows[0]?.total ?? (page.page > 1 ? await countStock(db, filter) : 0),
    rows: rows.map((r) => ({
      allocationId: r.allocationId,
      itemId: r.itemId,
      name: r.name,
      serialOrTag: r.serialOrTag,
      quantity: r.quantity,
      status: r.status,
      lab: r.labId ? { id: r.labId, name: r.labName! } : null,
      responsible: { id: r.responsibleId, name: r.responsibleName, role: r.responsibleRole },
      version: r.version,
    })),
  };
}

async function countStock(db: DbExecutor, filter: StockFilter) {
  const [r] = await db
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(allocations)
    .innerJoin(items, eq(items.id, allocations.itemId))
    .where(stockWhere(filter));
  return r?.n ?? 0;
}

/** Units per status across all labs (campus stock overview). */
export async function unitsByStatus(db: DbExecutor, labId?: string) {
  const rows = await db
    .select({
      status: allocations.status,
      units: sql<number>`sum(${allocations.quantity})`.mapWith(Number),
    })
    .from(allocations)
    .where(
      labId ? or(eq(allocations.labId, labId), eq(allocations.destinationLabId, labId)) : undefined,
    )
    .groupBy(allocations.status);
  return Object.fromEntries(rows.map((r) => [r.status, r.units])) as Partial<
    Record<InventoryStatus, number>
  >;
}

export interface HistoryRecord {
  id: string;
  occurredAt: Date;
  eventType: (typeof historyLines.$inferSelect)['eventType'];
  actorId: string;
  itemId: string;
  itemName: string;
  allocationId: string;
  quantity: number;
  fromStatus: InventoryStatus | null;
  toStatus: InventoryStatus | null;
  fromResponsibleId: string | null;
  toResponsibleId: string | null;
  fromLabId: string | null;
  toLabId: string | null;
  note: string | null;
  photoId: string | null;
  shipmentId: string | null;
  studentRequestId: string | null;
  auditId: string | null;
  correlationId: string;
  actor: { id: string; name: string };
  fromResponsible?: { id: string; name: string };
  toResponsible?: { id: string; name: string };
}

/**
 * History lines with people's names, newest first. Exactly one of itemId / labId / personId.
 * Bounded by `limit` (the services group then paginate; item histories are small at ~40 labs).
 */
export async function listHistory(
  db: DbExecutor,
  filter: { itemId?: string; labId?: string; personId?: string },
  limit = 2000,
): Promise<HistoryRecord[]> {
  const actor = alias(users, 'actor');
  const fromR = alias(users, 'from_r');
  const toR = alias(users, 'to_r');
  const where = filter.itemId
    ? eq(historyLines.itemId, filter.itemId)
    : filter.labId
      ? or(eq(historyLines.fromLabId, filter.labId), eq(historyLines.toLabId, filter.labId))
      : filter.personId
        ? or(
            eq(historyLines.fromResponsibleId, filter.personId),
            eq(historyLines.toResponsibleId, filter.personId),
          )
        : isNull(historyLines.id); // nothing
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
    .where(where)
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
