import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import type { AuthContext } from '@/contracts/auth/context';
import {
  STUDENT_ISSUE_CATEGORIES,
  STUDENT_ISSUE_CATEGORY_LABELS,
  STUDENT_ISSUE_STATUSES,
  type StudentIssueCategory,
  type StudentIssueStatus,
  type StudentIssueView,
} from '@/contracts/student-issues';
import { issueEvents, labs, studentIssues, users } from '@/server/db/schema';
import type { DbExecutor } from '@/server/repositories';
import { runCommand } from '@/server/services/shared/command';
import { requirePermission, type ServiceDeps } from '@/server/services/shared/context';
import { ServiceError, forbidden, notFound } from '@/server/services/shared/errors';
import { iso, isoRequired, parseInput } from '@/server/services/shared/mappers';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const CreateStudentIssueInput = z.object({
  category: z.enum(STUDENT_ISSUE_CATEGORIES),
  subject: z.string().trim().max(150).optional(),
  description: z.string().trim().min(10, 'Describe the issue in at least 10 characters.').max(2000),
});

export const VerifyStudentIssueInput = z.object({
  status: z.enum(['VERIFIED', 'RESOLVED']),
  note: z
    .string()
    .trim()
    .min(1, 'Write a short verification note for the private record.')
    .max(1000),
});

async function bindSession(tx: DbExecutor, ctx: AuthContext) {
  await tx.execute(sql`select set_config('portal.issue_session',${ctx.sessionId},true)`);
}

function review<T>(db: DbExecutor, ctx: AuthContext, read: (tx: DbExecutor) => Promise<T>) {
  requirePermission(ctx, 'studentIssue.review');
  if (ctx.role !== 'CENTRAL_MANAGER') throw forbidden();
  return db.transaction(async (tx) => {
    await bindSession(tx, ctx);
    return read(tx);
  });
}
export function countOpenStudentIssues(db: DbExecutor, ctx: AuthContext) {
  return review(db, ctx, async (db) => {
    const [row] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(studentIssues)
      .where(eq(studentIssues.status, 'OPEN'));
    return row?.n ?? 0;
  });
}

async function queryIssueRows(
  db: DbExecutor,
  where: ReturnType<typeof and> | ReturnType<typeof eq> | undefined,
  offset: number,
  limit: number,
): Promise<StudentIssueView[]> {
  const student = alias(users, 'issue_student');
  const verifier = alias(users, 'issue_verifier');
  const lm = alias(users, 'issue_lab_manager');
  const inst = alias(users, 'issue_instructor');

  const raw = await db
    .select({
      issue: studentIssues,
      studentName: student.name,
      reporterRole: student.role,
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
    .orderBy(desc(studentIssues.createdAt), desc(studentIssues.id))
    .offset(offset)
    .limit(limit);

  const events = raw.length
    ? await db
        .select()
        .from(issueEvents)
        .where(
          inArray(
            issueEvents.issueId,
            raw.map((r) => r.issue.id),
          ),
        )
        .orderBy(desc(issueEvents.createdAt))
    : [];
  return raw.map((r) => ({
    events: events
      .filter((e) => e.issueId === r.issue.id)
      .map((e) => ({ status: e.status, note: e.note, at: isoRequired(e.createdAt) })),
    id: r.issue.id,
    category: r.issue.category as StudentIssueCategory,
    subject: r.issue.subject,
    description: r.issue.description,
    status: r.issue.status as StudentIssueStatus,
    createdAt: isoRequired(r.issue.createdAt),
    student: {
      id: r.issue.studentId,
      role: r.reporterRole,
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

export function listAllStudentIssues(
  db: DbExecutor,
  ctx: AuthContext,
  filter: Parameters<typeof queryAll>[1],
) {
  return review(db, ctx, (tx) => queryAll(tx, filter));
}
async function queryAll(
  db: DbExecutor,
  filter: {
    status?: StudentIssueStatus;
    category?: StudentIssueCategory;
    labId?: string;
    page?: number;
  },
): Promise<{
  page: import('@/contracts').Page;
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

  const counts = {
    open: countsRow?.open ?? 0,
    verified: countsRow?.verified ?? 0,
    resolved: countsRow?.resolved ?? 0,
  };
  const total = filter.status
    ? counts[filter.status.toLowerCase() as keyof typeof counts]
    : counts.open + counts.verified + counts.resolved;
  const pageSize = 50,
    totalPages = Math.ceil(total / pageSize);
  const page = Math.min(Math.max(1, totalPages), Math.max(1, Math.trunc(filter.page || 1)));
  const rows = await queryIssueRows(
    db,
    fullConds.length ? and(...fullConds) : undefined,
    (page - 1) * pageSize,
    pageSize,
  );
  return {
    rows,
    counts,
    page: { page, pageSize, total, totalPages },
  };
}

export const studentIssuesService = {
  async list(
    deps: ServiceDeps,
    ctx: AuthContext,
    query: { status?: string; category?: string; labId?: string; page?: number },
  ) {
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
      const res = await listAllStudentIssues(deps.db, ctx, {
        status,
        category,
        labId: query.labId,
        page: query.page,
      });
      return { data: res.rows, counts: res.counts, page: res.page };
    }
    throw forbidden('Only the Central Manager can access student issue reports.');
  },

  create(deps: ServiceDeps, ctx: AuthContext, input: unknown, idempotencyKey: string) {
    return runCommand(
      deps,
      ctx,
      {
        name: 'studentIssue.submit',
        idempotencyKey,
        input,
        guard: () => {
          requirePermission(ctx, 'studentIssue.createOwn');
          if (ctx.role === 'CENTRAL_MANAGER') throw forbidden();
        },
      },
      async (tx, now) => {
        const body = parseInput(CreateStudentIssueInput, input);
        await bindSession(tx, ctx);
        const scope = ctx.labScope;
        const labId =
          scope.kind === 'STUDENT_LAB'
            ? scope.labId
            : scope.kind === 'LABS' && scope.labIds.length === 1
              ? scope.labIds[0]
              : null;
        const resolvedSubject =
          body.subject && body.subject.length >= 3
            ? body.subject
            : `${STUDENT_ISSUE_CATEGORY_LABELS[body.category]} report`;
        await tx.insert(studentIssues).values({
          studentId: ctx.userId,
          labId,
          category: body.category,
          subject: resolvedSubject,
          description: body.description,
          status: 'OPEN',
          createdAt: now,
        });
        return { submitted: true };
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
        await bindSession(tx, ctx);
        const [existing] = await tx
          .select()
          .from(studentIssues)
          .where(eq(studentIssues.id, issueId))
          .for('update');
        if (!existing) throw notFound('this student issue');
        if (existing.status === 'RESOLVED' || existing.status === body.status)
          throw new ServiceError(
            'ITEM_CHANGED',
            'This report was already reviewed. Refresh to see its status.',
          );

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
        };
      },
    );
  },
};
