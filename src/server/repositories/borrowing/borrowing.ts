/**
 * Borrowing data access (FR-12 – FR-15, D-030): student requests, their allocations and the four handover photos.
 * Data access only: no business rules (those live in src/server/services/borrowing). Every write that changes a
 * versioned row checks the expected version, so the first action wins.
 * `handover_photos` is append-only (trigger in 0004): there are deliberately no update or delete methods.
 */
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { InventoryStatus, RequestStatus } from '@/contracts/domain/enums';
import {
  allocations,
  handoverPhotos,
  historyLines,
  items,
  labs,
  photos,
  problems,
  studentRequests,
  users,
} from '@/server/db/schema';
import type { AllocationRow } from '@/server/repositories/inventory/allocations';
import { ConflictError, type DbExecutor } from '@/server/repositories/types';

export type StudentRequestRow = typeof studentRequests.$inferSelect;
export type HandoverPhotoRow = typeof handoverPhotos.$inferSelect;

export const borrowingRepository = {
  async findRequest(db: DbExecutor, id: string): Promise<StudentRequestRow | undefined> {
    const [row] = await db.select().from(studentRequests).where(eq(studentRequests.id, id));
    return row;
  },

  /** Locks one request FOR UPDATE (decisions and hand-overs on the same request run one at a time). */
  async lockRequest(tx: DbExecutor, id: string): Promise<StudentRequestRow | undefined> {
    const [row] = await tx
      .select()
      .from(studentRequests)
      .where(eq(studentRequests.id, id))
      .for('update');
    return row;
  },

  async insertRequest(
    tx: DbExecutor,
    values: typeof studentRequests.$inferInsert,
  ): Promise<StudentRequestRow> {
    const [row] = await tx.insert(studentRequests).values(values).returning();
    return row as StudentRequestRow;
  },

  /** Version-checked update; the version always advances (trigger `student_requests_version_advances`). */
  async updateRequest(
    tx: DbExecutor,
    id: string,
    expectedVersion: number,
    patch: Partial<
      Pick<StudentRequestRow, 'status' | 'instructorId' | 'decisionNote' | 'decidedAt' | 'dueAt'>
    >,
  ): Promise<StudentRequestRow> {
    const [row] = await tx
      .update(studentRequests)
      .set({ ...patch, version: expectedVersion + 1 })
      .where(and(eq(studentRequests.id, id), eq(studentRequests.version, expectedVersion)))
      .returning();
    if (!row) throw new ConflictError('This request has changed since it was read.');
    return row;
  },

  /** In lab units of one item at one lab, locked FOR UPDATE in ascending id order (deadlock-free). */
  async lockInLab(tx: DbExecutor, labId: string, itemId: string): Promise<AllocationRow[]> {
    return tx
      .select()
      .from(allocations)
      .where(
        and(
          eq(allocations.labId, labId),
          eq(allocations.itemId, itemId),
          eq(allocations.status, 'IN_LAB'),
        ),
      )
      .orderBy(asc(allocations.id))
      .for('update');
  },

  /** Total In lab units of one item at one lab (read-only; reserves nothing). */
  async inLabUnits(db: DbExecutor, labId: string, itemId: string): Promise<number> {
    const [row] = await db
      .select({ n: sql<number>`coalesce(sum(${allocations.quantity}), 0)::int` })
      .from(allocations)
      .where(
        and(
          eq(allocations.labId, labId),
          eq(allocations.itemId, itemId),
          eq(allocations.status, 'IN_LAB'),
        ),
      );
    return row?.n ?? 0;
  },

  /** The allocations of one request in the given statuses, locked FOR UPDATE in ascending id order. */
  async lockForRequest(
    tx: DbExecutor,
    requestId: string,
    statuses: InventoryStatus[],
  ): Promise<AllocationRow[]> {
    return tx
      .select()
      .from(allocations)
      .where(
        and(eq(allocations.studentRequestId, requestId), inArray(allocations.status, statuses)),
      )
      .orderBy(asc(allocations.id))
      .for('update');
  },

  async allocationsForRequests(db: DbExecutor, requestIds: string[]): Promise<AllocationRow[]> {
    if (!requestIds.length) return [];
    return db
      .select()
      .from(allocations)
      .where(inArray(allocations.studentRequestId, requestIds))
      .orderBy(asc(allocations.id));
  },

  async insertHandoverPhotos(
    tx: DbExecutor,
    rows: (typeof handoverPhotos.$inferInsert)[],
  ): Promise<HandoverPhotoRow[]> {
    if (!rows.length) return [];
    return tx.insert(handoverPhotos).values(rows).returning();
  },

  async handoverPhotosFor(db: DbExecutor, requestIds: string[]): Promise<HandoverPhotoRow[]> {
    if (!requestIds.length) return [];
    return db
      .select()
      .from(handoverPhotos)
      .where(inArray(handoverPhotos.studentRequestId, requestIds));
  },

  /** Photo ids among `photoIds` that are already handover evidence. */
  async photosAlreadyInHandover(db: DbExecutor, photoIds: string[]): Promise<string[]> {
    if (!photoIds.length) return [];
    const rows = await db
      .select({ id: handoverPhotos.photoId })
      .from(handoverPhotos)
      .where(inArray(handoverPhotos.photoId, photoIds));
    return rows.map((r) => r.id);
  },

  async photosByIds(db: DbExecutor, ids: string[]) {
    if (!ids.length) return [];
    return db.select().from(photos).where(inArray(photos.id, ids));
  },

  /** Labs a photo belongs to through handover evidence (for authorized photo retrieval). */
  async handoverPhotoLabIds(db: DbExecutor, photoId: string): Promise<string[]> {
    const rows = await db
      .select({ labId: studentRequests.labId })
      .from(handoverPhotos)
      .innerJoin(studentRequests, eq(studentRequests.id, handoverPhotos.studentRequestId))
      .where(eq(handoverPhotos.photoId, photoId));
    return rows.map((r) => r.labId);
  },

  /** Return problems already recorded for a request (one per return). */
  async returnProblemsFor(db: DbExecutor, requestIds: string[]) {
    if (!requestIds.length) return [];
    return db
      .select({
        id: problems.id,
        requestId: historyLines.studentRequestId,
        note: problems.note,
        reportedAt: problems.reportedAt,
      })
      .from(problems)
      .innerJoin(historyLines, eq(historyLines.id, problems.historyLineId))
      .where(
        and(
          eq(problems.source, 'RETURN_MISSING_OR_DAMAGED'),
          inArray(historyLines.studentRequestId, requestIds),
        ),
      );
  },

  /** The latest history time per (request, event), for "handed over on …" and "returned on …". */
  async eventTimes(db: DbExecutor, requestIds: string[]) {
    if (!requestIds.length) return [];
    return db
      .select({
        requestId: historyLines.studentRequestId,
        eventType: historyLines.eventType,
        at: sql<Date>`max(${historyLines.occurredAt})`.mapWith((v) => new Date(v)),
        photoId: sql<
          string | null
        >`(array_agg(${historyLines.photoId} order by ${historyLines.occurredAt} desc))[1]`,
      })
      .from(historyLines)
      .where(inArray(historyLines.studentRequestId, requestIds))
      .groupBy(historyLines.studentRequestId, historyLines.eventType);
  },

  /**
   * Requests of one lab with names, for the Lab Manager's lists. `withAllocationIn` keeps requests that have at
   * least one allocation in one of those statuses (e.g. Reserved for student for "Ready to hand over").
   */
  async listRequests(
    db: DbExecutor,
    filter: {
      labId?: string;
      id?: string;
      statuses?: RequestStatus[];
      withAllocationIn?: InventoryStatus[];
      studentId?: string;
    },
  ) {
    const student = alias(users, 'student');
    const instructor = alias(users, 'instructor');
    const conditions = [
      filter.labId ? eq(studentRequests.labId, filter.labId) : undefined,
      filter.id ? eq(studentRequests.id, filter.id) : undefined,
      filter.studentId ? eq(studentRequests.studentId, filter.studentId) : undefined,
      filter.statuses?.length ? inArray(studentRequests.status, filter.statuses) : undefined,
      filter.withAllocationIn?.length
        ? sql`exists (select 1 from ${allocations} a where a.student_request_id = ${studentRequests.id} and a.status in (${sql.join(
            filter.withAllocationIn.map((s) => sql`${s}`),
            sql`, `,
          )}))`
        : undefined,
    ].filter((c) => c !== undefined);
    return db
      .select({
        request: studentRequests,
        labName: labs.name,
        itemName: items.name,
        serialOrTag: items.serialOrTag,
        imageUrl: items.imageUrl,
        unitCostPaise: items.unitCostPaise,
        isConsumable: items.isConsumable,
        studentName: student.name,
        studentNumber: sql<string | null>`coalesce(${student.niatId}, ${student.studentId})`,
        instructorName: instructor.name,
      })
      .from(studentRequests)
      .innerJoin(labs, eq(labs.id, studentRequests.labId))
      .innerJoin(items, eq(items.id, studentRequests.itemId))
      .innerJoin(student, eq(student.id, studentRequests.studentId))
      .leftJoin(instructor, eq(instructor.id, studentRequests.instructorId))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(asc(studentRequests.decidedAt), asc(studentRequests.createdAt))
      .limit(500);
  },

  /** History lines of one request with people's names, newest first. */
  async historyForRequest(db: DbExecutor, requestId: string) {
    const actor = alias(users, 'actor');
    const fromR = alias(users, 'from_r');
    const toR = alias(users, 'to_r');
    return db
      .select({
        line: historyLines,
        actorName: actor.name,
        fromName: fromR.name,
        toName: toR.name,
      })
      .from(historyLines)
      .innerJoin(actor, eq(actor.id, historyLines.actorId))
      .leftJoin(fromR, eq(fromR.id, historyLines.fromResponsibleId))
      .leftJoin(toR, eq(toR.id, historyLines.toResponsibleId))
      .where(eq(historyLines.studentRequestId, requestId))
      .orderBy(desc(historyLines.occurredAt), desc(historyLines.id))
      .limit(500);
  },

  /** Development CLI lookups (src/server/dev). */
  async findUser(db: DbExecutor, id: string) {
    const [row] = await db.select().from(users).where(eq(users.id, id));
    return row;
  },
  async findStudent(db: DbExecutor, key: string) {
    const k = key.trim().toLowerCase();
    const [row] = await db
      .select()
      .from(users)
      .where(
        and(
          eq(users.role, 'STUDENT'),
          sql`(lower(coalesce(${users.niatId}, '')) = ${k} or lower(coalesce(${users.studentId}, '')) = ${k} or lower(coalesce(${users.ssoSubject}, '')) = ${k} or lower(coalesce(${users.email}, '')) = ${k})`,
        ),
      );
    return row;
  },
  async findStaffByEmailAnyRole(db: DbExecutor, email: string) {
    const [row] = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${email.trim().toLowerCase()}`);
    return row;
  },
  async findItems(db: DbExecutor, key: string) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key);
    return db
      .select()
      .from(items)
      .where(
        isUuid
          ? eq(items.id, key)
          : sql`lower(${items.name}) = ${key.trim().toLowerCase()} or lower(coalesce(${items.serialOrTag}, '')) = ${key.trim().toLowerCase()}`,
      )
      .limit(50);
  },
};
