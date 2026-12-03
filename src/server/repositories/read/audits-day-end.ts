/**
 * Read models for the Audits and Day-End Checklist pages (D-029, FR-16, FR-17, FR-18). Read-only.
 * Audit dates and day-end days are IST calendar days stored as dates, so range filters are plain inclusive
 * date comparisons.
 */
import { and, asc, desc, eq, inArray, isNotNull, ne, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { LabLifecycle } from '@/contracts/domain/enums';
import {
  audits,
  checklistItems,
  checklistVersions,
  dayEndRecords,
  labs,
  users,
} from '@/server/db/schema';
import type { DbExecutor } from '@/server/repositories/types';
import type { AuditSummaryRecord } from '@/server/repositories/read/movement-and-overview';

const all = (c: (SQL | undefined)[]) => {
  const d = c.filter((x): x is SQL => !!x);
  return d.length ? and(...d) : undefined;
};

export interface AuditFilter {
  labId?: string;
  from?: string;
  to?: string;
  missingOnly?: boolean;
}

/** Submitted audits, newest first. `missingOnly` keeps audits with at least one line marked Missing. */
export async function listSubmittedAudits(
  db: DbExecutor,
  f: AuditFilter,
  p: { page: number; pageSize: number },
): Promise<{ rows: AuditSummaryRecord[]; total: number }> {
  const submitter = alias(users, 'submitter');
  const missingSql = sql<number>`(select count(*) from audit_lines l where l.audit_id = "audits"."id" and l.mark = 'MISSING')`;
  const rows = await db
    .select({
      a: audits,
      labName: labs.name,
      submitterName: submitter.name,
      lineCount:
        sql<number>`(select count(*) from audit_lines l where l.audit_id = "audits"."id")`.mapWith(
          Number,
        ),
      missingCount: missingSql.mapWith(Number),
      total: sql<number>`count(*) over ()`.mapWith(Number),
    })
    .from(audits)
    .innerJoin(labs, eq(labs.id, audits.labId))
    .leftJoin(submitter, eq(submitter.id, audits.submittedById))
    .where(
      all([
        isNotNull(audits.submittedAt),
        f.labId ? eq(audits.labId, f.labId) : undefined,
        f.from ? sql`${audits.auditDate} >= ${f.from}` : undefined,
        f.to ? sql`${audits.auditDate} <= ${f.to}` : undefined,
        f.missingOnly ? sql`${missingSql} > 0` : undefined,
      ]),
    )
    .orderBy(desc(audits.auditDate), desc(audits.submittedAt))
    .limit(p.pageSize)
    .offset((p.page - 1) * p.pageSize);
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

export interface DayEndChecklistRecord {
  lab: { id: string; name: string; lifecycle: LabLifecycle };
  record: typeof dayEndRecords.$inferSelect | null;
  closedByName: string | null;
  checklistEffectiveFrom: string | null;
  /** The checklist version in force for this record, with what was ticked. Empty when not completed. */
  answers: { id: string; label: string; position: number; ticked: boolean }[];
}

/**
 * One row per lab that is not deactivated for the given IST day (a specific lab is returned whatever its
 * lifecycle). A day is closed only when a day-end record exists; that record keeps the checklist version it
 * used, so past days show the historical list, never today's.
 */
export async function dayEndChecklistRows(
  db: DbExecutor,
  day: string,
  labId?: string,
): Promise<DayEndChecklistRecord[]> {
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
    .where(labId ? eq(labs.id, labId) : ne(labs.lifecycle, 'DEACTIVATED'))
    .orderBy(asc(labs.name));

  const versionIds = [
    ...new Set(rows.map((r) => r.record?.checklistVersionId).filter(Boolean)),
  ] as string[];
  const itemRows = versionIds.length
    ? await db
        .select()
        .from(checklistItems)
        .where(inArray(checklistItems.versionId, versionIds))
        .orderBy(asc(checklistItems.position))
    : [];
  return rows.map((r) => {
    const ticked = new Set(r.record?.tickedItemIds ?? []);
    return {
      lab: r.lab as DayEndChecklistRecord['lab'],
      record: r.record,
      closedByName: r.closerName,
      checklistEffectiveFrom: r.effectiveFrom,
      answers: r.record
        ? itemRows
            .filter((i) => i.versionId === r.record!.checklistVersionId)
            .map((i) => ({
              id: i.id,
              label: i.label,
              position: i.position,
              ticked: ticked.has(i.id),
            }))
        : [],
    };
  });
}
