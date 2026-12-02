import { and, asc, desc, eq, isNull, lte } from 'drizzle-orm';
import {
  auditLines,
  audits,
  checklistItems,
  checklistVersions,
  dayEndRecords,
} from '@/server/db/schema';
import { ConflictError, NotFoundError, type DbExecutor } from '@/server/repositories/types';

export type ChecklistVersionRow = typeof checklistVersions.$inferSelect;
export type ChecklistItemRow = typeof checklistItems.$inferSelect;
export type DayEndRow = typeof dayEndRecords.$inferSelect;
export type AuditRow = typeof audits.$inferSelect;
export type AuditLineRow = typeof auditLines.$inferSelect;

/** Versioned day-end checklist (FR-18). Append-only: a change is always a new version. */
export interface ChecklistsRepository {
  insertVersion(
    tx: DbExecutor,
    effectiveFrom: string,
    labels: string[],
    createdById: string,
  ): Promise<{ version: ChecklistVersionRow; items: ChecklistItemRow[] }>;
  /** The version in force on `day`: the latest-created version with effective_from <= day. */
  effectiveOn(
    db: DbExecutor,
    day: string,
  ): Promise<{ version: ChecklistVersionRow; items: ChecklistItemRow[] } | undefined>;
}

export const checklistsRepository: ChecklistsRepository = {
  async insertVersion(tx, effectiveFrom, labels, createdById) {
    const [version] = await tx
      .insert(checklistVersions)
      .values({ effectiveFrom, createdById })
      .returning();
    const v = version as ChecklistVersionRow;
    const items = await tx
      .insert(checklistItems)
      .values(labels.map((label, i) => ({ versionId: v.id, position: i + 1, label })))
      .returning();
    return { version: v, items };
  },
  async effectiveOn(db, day) {
    const [version] = await db
      .select()
      .from(checklistVersions)
      .where(lte(checklistVersions.effectiveFrom, day))
      .orderBy(desc(checklistVersions.effectiveFrom), desc(checklistVersions.createdAt))
      .limit(1);
    if (!version) return undefined;
    const items = await db
      .select()
      .from(checklistItems)
      .where(eq(checklistItems.versionId, version.id))
      .orderBy(asc(checklistItems.position));
    return { version, items };
  },
};

/** One record per lab per day (unique index). The database checks every item is ticked. Append-only. */
export interface DayEndRepository {
  close(
    tx: DbExecutor,
    record: Pick<
      DayEndRow,
      'labId' | 'day' | 'checklistVersionId' | 'tickedItemIds' | 'closedById'
    >,
  ): Promise<DayEndRow>;
  findForDay(db: DbExecutor, labId: string, day: string): Promise<DayEndRow | undefined>;
}

export const dayEndRepository: DayEndRepository = {
  async close(tx, record) {
    const [row] = await tx.insert(dayEndRecords).values(record).returning();
    return row as DayEndRow;
  },
  async findForDay(db, labId, day) {
    const [row] = await db
      .select()
      .from(dayEndRecords)
      .where(and(eq(dayEndRecords.labId, labId), eq(dayEndRecords.day, day)));
    return row;
  },
};

/** Audits (FR-16): lines are editable only until the audit is submitted (then frozen by trigger). */
export interface AuditsRepository {
  start(
    tx: DbExecutor,
    audit: Pick<AuditRow, 'labId' | 'auditDate' | 'startedById'>,
    lines: Omit<typeof auditLines.$inferInsert, 'auditId'>[],
  ): Promise<AuditRow>;
  submit(
    tx: DbExecutor,
    id: string,
    expectedVersion: number,
    submittedById: string,
  ): Promise<AuditRow>;
  findWithLines(
    db: DbExecutor,
    id: string,
  ): Promise<{ audit: AuditRow; lines: AuditLineRow[] } | undefined>;
}

export const auditsRepository: AuditsRepository = {
  async start(tx, audit, lines) {
    const [row] = await tx.insert(audits).values(audit).returning();
    const created = row as AuditRow;
    if (lines.length)
      await tx.insert(auditLines).values(lines.map((l) => ({ ...l, auditId: created.id })));
    return created;
  },
  async submit(tx, id, expectedVersion, submittedById) {
    const [row] = await tx
      .update(audits)
      .set({ submittedById, submittedAt: new Date(), version: expectedVersion + 1 })
      .where(
        and(eq(audits.id, id), eq(audits.version, expectedVersion), isNull(audits.submittedAt)),
      )
      .returning();
    if (!row) {
      const [exists] = await tx.select({ v: audits.version }).from(audits).where(eq(audits.id, id));
      if (!exists) throw new NotFoundError(`Audit ${id} not found.`);
      throw new ConflictError('This audit has changed or was already submitted.', exists.v);
    }
    return row;
  },
  async findWithLines(db, id) {
    const [audit] = await db.select().from(audits).where(eq(audits.id, id));
    if (!audit) return undefined;
    const lines = await db
      .select()
      .from(auditLines)
      .where(eq(auditLines.auditId, id))
      .orderBy(asc(auditLines.id));
    return { audit, lines };
  },
};
