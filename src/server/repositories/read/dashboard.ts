/**
 * Read models for the Central Manager Home dashboard (D-029). Read-only, no business rules.
 * Counts here define the sidebar badges too, so Home and the sidebar always agree.
 */
import { and, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { HistoryEventType, ShipmentKind } from '@/contracts/domain/enums';
import {
  allocations,
  historyLines,
  items,
  labs,
  problems,
  shipments,
  transferRequests,
  users,
} from '@/server/db/schema';
import type { DbExecutor } from '@/server/repositories/types';

/** Units With Central Manager (the Central Store) per item id. */
export async function centralAvailability(
  db: DbExecutor,
  itemIds: string[],
): Promise<Map<string, number>> {
  if (!itemIds.length) return new Map();
  const rows = await db
    .select({
      itemId: allocations.itemId,
      units: sql<number>`sum(${allocations.quantity})`.mapWith(Number),
    })
    .from(allocations)
    .where(
      and(eq(allocations.status, 'WITH_CENTRAL_MANAGER'), inArray(allocations.itemId, itemIds)),
    )
    .groupBy(allocations.itemId);
  return new Map(rows.map((r) => [r.itemId, r.units]));
}

/** Sidebar and Home counts: Incoming = hand-backs in transit; Requests = Waiting; Problems = open records. */
export async function dashboardCounts(db: DbExecutor) {
  const [row] = await db
    .select({
      incoming:
        sql<number>`(select count(*) from ${shipments} where ${shipments.kind} = 'LAB_HANDBACK' and ${shipments.state} = 'IN_TRANSIT')`.mapWith(
          Number,
        ),
      requests:
        sql<number>`(select count(*) from ${transferRequests} where ${transferRequests.state} = 'WAITING')`.mapWith(
          Number,
        ),
      problems: sql<number>`(select count(*) from ${problems})`.mapWith(Number),
    })
    .from(sql`(select 1) as one`);
  return row!;
}

export interface DashboardHistoryRow {
  id: string;
  occurredAt: Date;
  eventType: HistoryEventType;
  quantity: number;
  itemId: string;
  itemName: string;
  actorId: string;
  actorName: string;
  fromLabName: string | null;
  toLabName: string | null;
  toStatus: string | null;
  note: string | null;
  shipmentId: string | null;
  shipmentKind: ShipmentKind | null;
  correlationId: string;
}

/** History lines with names, newest first. `from` inclusive, `to` exclusive (UTC instants). */
export async function historyLinesForDashboard(
  db: DbExecutor,
  range: { from?: Date; to?: Date },
  limit: number,
): Promise<DashboardHistoryRow[]> {
  const actor = alias(users, 'actor');
  const fromLab = alias(labs, 'from_lab');
  const toLab = alias(labs, 'to_lab');
  const conditions = [
    range.from ? gte(historyLines.occurredAt, range.from) : undefined,
    range.to ? lt(historyLines.occurredAt, range.to) : undefined,
  ].filter((c): c is NonNullable<typeof c> => !!c);
  const rows = await db
    .select({
      line: historyLines,
      itemName: items.name,
      actorName: actor.name,
      fromLabName: fromLab.name,
      toLabName: toLab.name,
      shipmentKind: shipments.kind,
    })
    .from(historyLines)
    .innerJoin(items, eq(items.id, historyLines.itemId))
    .innerJoin(actor, eq(actor.id, historyLines.actorId))
    .leftJoin(fromLab, eq(fromLab.id, historyLines.fromLabId))
    .leftJoin(toLab, eq(toLab.id, historyLines.toLabId))
    .leftJoin(shipments, eq(shipments.id, historyLines.shipmentId))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(historyLines.occurredAt), desc(historyLines.id))
    .limit(limit);
  return rows.map(({ line, itemName, actorName, fromLabName, toLabName, shipmentKind }) => ({
    id: line.id,
    occurredAt: line.occurredAt,
    eventType: line.eventType,
    quantity: line.quantity,
    itemId: line.itemId,
    itemName,
    actorId: line.actorId,
    actorName,
    fromLabName,
    toLabName,
    toStatus: line.toStatus,
    note: line.note,
    shipmentId: line.shipmentId,
    shipmentKind,
    correlationId: line.correlationId,
  }));
}
