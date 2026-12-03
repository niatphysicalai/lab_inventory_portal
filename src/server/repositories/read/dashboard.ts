/**
 * Read models for the Central Manager Home dashboard (D-029, D-030 §2). Read-only, no business rules.
 * Counts here define the sidebar badges too, so Home and the sidebar always agree.
 */
import { and, asc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import {
  allocations,
  centralRequestLines,
  centralRequests,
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

/**
 * Sidebar counts. Incoming = everything the Central Manager must receive: hand-backs (LAB_HANDBACK) and
 * campus-request shipments (LAB_TO_CENTRAL) in transit. Requests = Waiting Lab Manager requests.
 * Problems = open records.
 */
export async function dashboardCounts(db: DbExecutor) {
  const [row] = await db
    .select({
      incoming:
        sql<number>`(select count(*) from ${shipments} where ${shipments.kind}::text in ('LAB_HANDBACK', 'LAB_TO_CENTRAL') and ${shipments.state} = 'IN_TRANSIT')`.mapWith(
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

/** A Central Manager request to a campus that is still outstanding (D-030 §3). */
export interface OutstandingCampusRequestRow {
  id: string;
  labId: string;
  labName: string;
  createdAt: Date;
  shortfallNote: string | null;
  state: 'WAITING' | 'ACTIONED';
  shipmentState: 'RESERVED' | 'IN_TRANSIT' | 'COMPLETED' | null;
  responsibleName: string | null;
  lines: { description: string; quantity: number }[];
}

/**
 * Outstanding = Waiting, or Actioned with a shipment that is not Completed. Oldest first. The responsible
 * person is the campus's current Lab Manager.
 */
export async function outstandingCampusRequests(
  db: DbExecutor,
): Promise<OutstandingCampusRequestRow[]> {
  const rows = await db
    .select({
      id: centralRequests.id,
      labId: centralRequests.labId,
      labName: labs.name,
      createdAt: centralRequests.createdAt,
      shortfallNote: centralRequests.shortfallNote,
      state: centralRequests.state,
      shipmentState: shipments.state,
      responsibleName: users.name,
    })
    .from(centralRequests)
    .innerJoin(labs, eq(labs.id, centralRequests.labId))
    .leftJoin(users, eq(users.id, labs.labAssociateId))
    .leftJoin(shipments, eq(shipments.id, centralRequests.resultingShipmentId))
    .where(
      or(
        eq(centralRequests.state, 'WAITING'),
        and(eq(centralRequests.state, 'ACTIONED'), ne(shipments.state, 'COMPLETED')),
      ),
    )
    .orderBy(asc(centralRequests.createdAt), asc(centralRequests.id));
  if (!rows.length) return [];
  const lines = await db
    .select({
      requestId: centralRequestLines.centralRequestId,
      description: items.name,
      quantity: centralRequestLines.quantity,
    })
    .from(centralRequestLines)
    .innerJoin(items, eq(items.id, centralRequestLines.itemId))
    .where(
      inArray(
        centralRequestLines.centralRequestId,
        rows.map((r) => r.id),
      ),
    );
  return rows.map((r) => ({
    ...r,
    lines: lines
      .filter((l) => l.requestId === r.id)
      .map((l) => ({ description: l.description, quantity: l.quantity })),
  }));
}
