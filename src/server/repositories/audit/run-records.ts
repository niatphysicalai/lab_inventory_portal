/**
 * Lab Manager audit run (FR-16): reads and writes for starting, marking and submitting an audit.
 * Lines are frozen by the database once the audit is submitted (migration 0001 section 8).
 */
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { AuditGroup, AuditMark, InventoryStatus } from '@/contracts/domain/enums';
import { allocations, auditLines, audits, items, users } from '@/server/db/schema';
import type { DbExecutor } from '@/server/repositories/types';

export interface AuditListRow {
  id: string;
  auditDate: string;
  submittedAt: Date | null;
  submittedByName: string | null;
  lineCount: number;
  markedCount: number;
  missingCount: number;
}

/** One lab's audits: in progress first, then newest first. */
export async function listAuditsForLab(db: DbExecutor, labId: string): Promise<AuditListRow[]> {
  const submitter = alias(users, 'submitter');
  const rows = await db
    .select({
      a: audits,
      submitterName: submitter.name,
      lineCount:
        sql<number>`(select count(*) from audit_lines l where l.audit_id = "audits"."id")`.mapWith(
          Number,
        ),
      markedCount:
        sql<number>`(select count(*) from audit_lines l where l.audit_id = "audits"."id" and l.mark is not null)`.mapWith(
          Number,
        ),
      missingCount:
        sql<number>`(select count(*) from audit_lines l where l.audit_id = "audits"."id" and l.mark = 'MISSING')`.mapWith(
          Number,
        ),
    })
    .from(audits)
    .leftJoin(submitter, eq(submitter.id, audits.submittedById))
    .where(eq(audits.labId, labId))
    .orderBy(sql`${audits.submittedAt} is not null`, desc(audits.auditDate), desc(audits.id));
  return rows.map((r) => ({
    id: r.a.id,
    auditDate: r.a.auditDate,
    submittedAt: r.a.submittedAt,
    submittedByName: r.submitterName,
    lineCount: r.lineCount,
    markedCount: r.markedCount,
    missingCount: r.missingCount,
  }));
}

export interface AuditLineRecord {
  id: string;
  allocationId: string;
  itemId: string;
  itemName: string;
  unitCostPaise: number;
  quantity: number;
  group: AuditGroup;
  studentId: string | null;
  studentName: string | null;
  mark: AuditMark | null;
  photoId: string | null;
}

export async function auditLinesWithCost(
  db: DbExecutor,
  auditId: string,
): Promise<AuditLineRecord[]> {
  const student = alias(users, 'student');
  const rows = await db
    .select({
      l: auditLines,
      itemName: items.name,
      unitCostPaise: items.unitCostPaise,
      studentName: student.name,
    })
    .from(auditLines)
    .innerJoin(items, eq(items.id, auditLines.itemId))
    .leftJoin(student, eq(student.id, auditLines.studentId))
    .where(eq(auditLines.auditId, auditId))
    .orderBy(asc(auditLines.group), asc(items.name), asc(student.name), asc(auditLines.id));
  return rows.map((r) => ({
    id: r.l.id,
    allocationId: r.l.allocationId,
    itemId: r.l.itemId,
    itemName: r.itemName,
    unitCostPaise: Number(r.unitCostPaise),
    quantity: r.l.quantity,
    group: r.l.group,
    studentId: r.l.studentId,
    studentName: r.studentName,
    mark: r.l.mark,
    photoId: r.l.photoId,
  }));
}

export async function findAudit(db: DbExecutor, id: string) {
  const [row] = await db.select().from(audits).where(eq(audits.id, id));
  return row;
}

export async function lockAudit(tx: DbExecutor, id: string) {
  const [row] = await tx.select().from(audits).where(eq(audits.id, id)).for('update');
  return row;
}

/** Everything the lab is responsible for that an audit covers: In lab and With student (FR-16). */
export async function auditableAllocations(db: DbExecutor, labId: string) {
  return db
    .select()
    .from(allocations)
    .where(
      and(
        eq(allocations.labId, labId),
        inArray(allocations.status, ['IN_LAB', 'WITH_STUDENT'] as InventoryStatus[]),
      ),
    )
    .orderBy(asc(allocations.id));
}

export async function allocationsByIds(tx: DbExecutor, ids: string[]) {
  if (!ids.length) return [];
  return tx.select().from(allocations).where(inArray(allocations.id, ids));
}

export async function setLineMark(
  tx: DbExecutor,
  lineId: string,
  mark: AuditMark | null,
  photoId: string | null,
) {
  await tx.update(auditLines).set({ mark, photoId }).where(eq(auditLines.id, lineId));
}

export interface LabHoldingRecord {
  allocationId: string;
  version: number;
  itemId: string;
  itemName: string;
  quantity: number;
  status: InventoryStatus;
  studentName: string | null;
}

/** Everything a lab holds with these statuses, with item and student names (lab closure screen). */
export async function labHoldings(
  db: DbExecutor,
  labId: string,
  statuses: InventoryStatus[],
): Promise<LabHoldingRecord[]> {
  const student = alias(users, 'student');
  const rows = await db
    .select({
      id: allocations.id,
      version: allocations.version,
      itemId: allocations.itemId,
      itemName: items.name,
      quantity: allocations.quantity,
      status: allocations.status,
      studentName: student.name,
    })
    .from(allocations)
    .innerJoin(items, eq(items.id, allocations.itemId))
    .leftJoin(student, eq(student.id, allocations.studentId))
    .where(and(eq(allocations.labId, labId), inArray(allocations.status, statuses)))
    .orderBy(asc(items.name), asc(allocations.id));
  return rows.map((r) => ({
    allocationId: r.id,
    version: r.version,
    itemId: r.itemId,
    itemName: r.itemName,
    quantity: r.quantity,
    status: r.status,
    studentName: r.studentName,
  }));
}
