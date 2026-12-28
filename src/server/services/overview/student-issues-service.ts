/**
 * Student issue escalations sent directly to the Central Manager (Lab Manager, Instructor, Lab Facilities).
 *
 * Security & privacy:
 * - Only Students (`studentIssue.createOwn`) can submit issues; studentId and labId always come from the session.
 * - Students can view only their own issues.
 * - Only the Central Manager (`studentIssue.review`) can view all issues and verify/resolve them.
 * - Lab Managers and Instructors have NO access (403), since students may report issues about them.
 */
import { and, desc, eq, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import type { AuthContext } from '@/contracts/auth/context';
import {
  STUDENT_ISSUE_CATEGORIES,
  STUDENT_ISSUE_STATUSES,
  type StudentIssueCategory,
  type StudentIssueStatus,
  type StudentIssueView,
} from '@/contracts/student-issues';
import { labs, studentIssues, users } from '@/server/db/schema';
import type { DbExecutor } from '@/server/repositories';
import { runCommand } from '@/server/services/shared/command';
import { actorOf, requirePermission, type ServiceDeps } from '@/server/services/shared/context';
import { forbidden, notFound } from '@/server/services/shared/errors';
import { iso, isoRequired, parseInput } from '@/server/services/shared/mappers';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const CreateStudentIssueInput = z.object({
  category: z.enum(STUDENT_ISSUE_CATEGORIES),
  subject: z.string().trim().min(3, 'Write a short subject (at least 3 characters).').max(150),
  description: z.string().trim().min(10, 'Describe the issue in at least 10 characters.').max(2000),
});

export const VerifyStudentIssueInput = z.object({
  status: z.enum(['VERIFIED', 'RESOLVED']),
  note: z.string().trim().min(1, 'Write a short verification note for the student.').max(1000),
});

export async function countOpenStudentIssues(db: DbExecutor): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(studentIssues)
    .where(eq(studentIssues.status, 'OPEN'));
  return row?.n ?? 0;
}

async function queryIssueRows(
  db: DbExecutor,
  where: ReturnType<typeof and> | ReturnType<typeof eq> | undefined,
  limit = 200,
): Promise<StudentIssueView[]> {
  const student = alias(users, 'issue_student');
  const verifier = alias(users, 'issue_verifier');
  const lm = alias(users, 'issue_lab_manager');
  const inst = alias(users, 'issue_instructor');

  const raw = await db
    .select({
      issue: studentIssues,
      studentName: student.name,
      studentNumber: student.studentId,
      studentNiatId: student.niatId,
      labName: labs.name,
      lmName: lm.name,
      instName: inst.name,
      verifierName: verifier.name,
    })
    .from(studentIssues)
    .innerJoin(student, eq(student.id, studentIssues.studentId))
    .leftJoin(labs, eq(labs.id, studentIssues.labId))
    .leftJoin(lm, eq(lm.id, labs.labAssociateId))
    .leftJoin(inst, eq(inst.id, labs.instructorId))
    .leftJoin(verifier, eq(verifier.id, studentIssues.verifiedById))
    .where(where)
    .orderBy(desc(studentIssues.createdAt))
    .limit(limit);

  return raw.map((r) => ({
    id: r.issue.id,
    category: r.issue.category as StudentIssueCategory,
    subject: r.issue.subject,
    description: r.issue.description,
    status: r.issue.status as StudentIssueStatus,
    createdAt: isoRequired(r.issue.createdAt),
    student: {
      id: r.issue.studentId,
      name: r.studentName,
      studentId: r.studentNumber ?? null,
      niatId: r.studentNiatId ?? null,
    },
    lab:
      r.issue.labId && r.labName
        ? {
            id: r.issue.labId,
            name: r.labName,
            labManagerName: r.lmName ?? null,
            instructorName: r.instName ?? null,
          }
        : null,
    verifiedBy:
      r.issue.verifiedById && r.verifierName
        ? { id: r.issue.verifiedById, name: r.verifierName }
        : null,
    verifiedAt: iso(r.issue.verifiedAt),
    verificationNote: r.issue.verificationNote ?? null,
  }));
}

export async function listOwnStudentIssues(
  db: DbExecutor,
  studentId: string,
): Promise<StudentIssueView[]> {
  return queryIssueRows(db, eq(studentIssues.studentId, studentId), 100);
}

export async function listAllStudentIssues(
  db: DbExecutor,
  filter: {
    status?: StudentIssueStatus;
    category?: StudentIssueCategory;
    labId?: string;
  },
): Promise<{
  rows: StudentIssueView[];
  counts: { open: number; verified: number; resolved: number };
}> {
  const baseConds = [
    filter.category ? eq(studentIssues.category, filter.category) : undefined,
    filter.labId && UUID_RE.test(filter.labId) ? eq(studentIssues.labId, filter.labId) : undefined,
  ].filter((c) => c !== undefined);

  const [countsRow] = await db
    .select({
      open: sql<number>`count(*) filter (where ${studentIssues.status} = 'OPEN')::int`,
      verified: sql<number>`count(*) filter (where ${studentIssues.status} = 'VERIFIED')::int`,
      resolved: sql<number>`count(*) filter (where ${studentIssues.status} = 'RESOLVED')::int`,
    })
    .from(studentIssues)
    .where(baseConds.length ? and(...baseConds) : undefined);

  const fullConds = [
    ...baseConds,
    filter.status && (STUDENT_ISSUE_STATUSES as readonly string[]).includes(filter.status)
      ? eq(studentIssues.status, filter.status)
      : undefined,
  ].filter((c) => c !== undefined);

  const rows = await queryIssueRows(db, fullConds.length ? and(...fullConds) : undefined, 200);
  return {
    rows,
    counts: {
      open: countsRow?.open ?? 0,
      verified: countsRow?.verified ?? 0,
      resolved: countsRow?.resolved ?? 0,
    },
  };
}

export const studentIssuesService = {
  async list(
    deps: ServiceDeps,
    ctx: AuthContext,
    query: { status?: string; category?: string; labId?: string },
  ) {
    if (ctx.role === 'STUDENT') {
      requirePermission(ctx, 'studentIssue.createOwn');
      const rows = await listOwnStudentIssues(deps.db, ctx.userId);
      return { data: rows };
    }
    if (ctx.role === 'CENTRAL_MANAGER') {
      requirePermission(ctx, 'studentIssue.review');
      const status = (STUDENT_ISSUE_STATUSES as readonly string[]).includes(query.status ?? '')
        ? (query.status as StudentIssueStatus)
        : undefined;
      const category = (STUDENT_ISSUE_CATEGORIES as readonly string[]).includes(
        query.category ?? '',
      )
        ? (query.category as StudentIssueCategory)
        : undefined;
      const res = await listAllStudentIssues(deps.db, {
        status,
        category,
        labId: query.labId,
      });
      return { data: res.rows, counts: res.counts };
    }
    throw forbidden('Only students and the Central Manager can access student issue reports.');
  },

  create(deps: ServiceDeps, ctx: AuthContext, input: unknown, idempotencyKey: string) {
    return runCommand(
      deps,
      ctx,
      {
        name: 'studentIssue.create',
        idempotencyKey,
        input,
        guard: () => {
          requirePermission(ctx, 'studentIssue.createOwn');
          if (ctx.role !== 'STUDENT') throw forbidden('Only students can submit issue reports.');
        },
      },
      async (tx, now) => {
        const body = parseInput(CreateStudentIssueInput, input);
        const labId = actorOf(ctx).labIds[0] ?? null;
        const [created] = await tx
          .insert(studentIssues)
          .values({
            studentId: ctx.userId,
            labId,
            category: body.category,
            subject: body.subject,
            description: body.description,
            status: 'OPEN',
            createdAt: now,
          })
          .returning();

        return {
          id: created!.id,
          category: created!.category as StudentIssueCategory,
          subject: created!.subject,
          status: created!.status as StudentIssueStatus,
          createdAt: isoRequired(created!.createdAt),
        };
      },
    );
  },

  verify(
    deps: ServiceDeps,
    ctx: AuthContext,
    issueId: string,
    input: unknown,
    idempotencyKey: string,
  ) {
    return runCommand(
      deps,
      ctx,
      {
        name: 'studentIssue.verify',
        idempotencyKey,
        input: { issueId, input },
        guard: () => {
          requirePermission(ctx, 'studentIssue.review');
          if (ctx.role !== 'CENTRAL_MANAGER') {
            throw forbidden('Only the Central Manager can verify student issue reports.');
          }
        },
      },
      async (tx, now) => {
        if (!UUID_RE.test(issueId)) throw notFound('this student issue');
        const body = parseInput(VerifyStudentIssueInput, input);
        const [existing] = await tx
          .select()
          .from(studentIssues)
          .where(eq(studentIssues.id, issueId));
        if (!existing) throw notFound('this student issue');

        const [updated] = await tx
          .update(studentIssues)
          .set({
            status: body.status,
            verifiedById: ctx.userId,
            verifiedAt: now,
            verificationNote: body.note,
          })
          .where(eq(studentIssues.id, issueId))
          .returning();

        return {
          id: updated!.id,
          status: updated!.status as StudentIssueStatus,
          verifiedAt: iso(updated!.verifiedAt),
          verificationNote: updated!.verificationNote,
        };
      },
    );
  },
};
