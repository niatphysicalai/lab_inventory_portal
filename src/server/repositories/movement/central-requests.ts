/**
 * D-030 Central Manager requests to a campus. Data access only: no business rules (those live in
 * src/server/services/movement/central-requests-service.ts). Requests and their lines are never deleted
 * (triggers); lines never change after insert; the header changes once (WAITING → ACTIONED) with a version check.
 */
import { and, asc, eq } from 'drizzle-orm';
import { centralRequestLines, centralRequests } from '@/server/db/schema';
import { ConflictError, NotFoundError, type DbExecutor } from '@/server/repositories/types';

export type CentralRequestRow = typeof centralRequests.$inferSelect;
export type CentralRequestLineRow = typeof centralRequestLines.$inferSelect;

export const centralRequestsRepository = {
  async insert(
    tx: DbExecutor,
    header: Pick<CentralRequestRow, 'labId' | 'requestedById' | 'reason' | 'instructions'> & {
      createdAt: Date;
    },
    lines: { itemId: string; quantity: number }[],
  ): Promise<{ request: CentralRequestRow; lines: CentralRequestLineRow[] }> {
    const [request] = await tx.insert(centralRequests).values(header).returning();
    const created = request as CentralRequestRow;
    const lineRows = await tx
      .insert(centralRequestLines)
      .values(lines.map((l) => ({ ...l, centralRequestId: created.id })))
      .returning();
    return { request: created, lines: lineRows };
  },

  async findById(
    db: DbExecutor,
    id: string,
  ): Promise<{ request: CentralRequestRow; lines: CentralRequestLineRow[] } | undefined> {
    const [request] = await db.select().from(centralRequests).where(eq(centralRequests.id, id));
    if (!request) return undefined;
    const lines = await db
      .select()
      .from(centralRequestLines)
      .where(eq(centralRequestLines.centralRequestId, id))
      .orderBy(asc(centralRequestLines.id));
    return { request, lines };
  },

  /** Row lock so two Lab Manager sessions preparing the same request run one after the other. */
  async lockForUpdate(tx: DbExecutor, id: string): Promise<CentralRequestRow> {
    const [row] = await tx
      .select()
      .from(centralRequests)
      .where(eq(centralRequests.id, id))
      .for('update');
    if (!row) throw new NotFoundError(`Central request ${id} not found.`);
    return row;
  },

  /** WAITING → ACTIONED, once (first action wins). */
  async markActioned(
    tx: DbExecutor,
    id: string,
    expectedVersion: number,
    patch: {
      actionedById: string;
      actionedAt: Date;
      resultingShipmentId: string;
      shortfallNote: string | null;
    },
  ): Promise<CentralRequestRow> {
    const [row] = await tx
      .update(centralRequests)
      .set({ ...patch, state: 'ACTIONED', version: expectedVersion + 1 })
      .where(
        and(
          eq(centralRequests.id, id),
          eq(centralRequests.version, expectedVersion),
          eq(centralRequests.state, 'WAITING'),
        ),
      )
      .returning();
    if (!row) throw new ConflictError('This request has already been prepared or has changed.');
    return row;
  },
};
