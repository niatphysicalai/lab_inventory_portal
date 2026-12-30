import { and, eq, inArray, isNull, asc } from 'drizzle-orm';
import type { AuthContext } from '@/contracts/auth/context';
import {
  allocations,
  items,
  users,
  labs,
  studentRequests,
  problems,
  problemResolutions,
  historyLines,
} from '@/server/db/schema';
import { requirePermission, nowOf, type ServiceDeps } from '@/server/services/shared/context';
import { forbidden } from '@/server/services/shared/errors';

export async function studentFollowUp(deps: ServiceDeps, ctx: AuthContext) {
  requirePermission(ctx, 'studentLog.read');
  if (ctx.role !== 'CENTRAL_MANAGER') throw forbidden();
  const details = {
    studentId: users.id,
    name: users.name,
    niatId: users.niatId,
    email: users.email,
    lab: labs.name,
    item: items.name,
    serial: items.serialOrTag,
  };
  const [loans, incidents] = await Promise.all([
    deps.db
      .select({
        ...details,
        id: allocations.id,
        quantity: allocations.quantity,
        due: studentRequests.dueAt,
        status: allocations.status,
      })
      .from(allocations)
      .innerJoin(users, eq(users.id, allocations.studentId))
      .innerJoin(labs, eq(labs.id, allocations.labId))
      .innerJoin(items, eq(items.id, allocations.itemId))
      .leftJoin(studentRequests, eq(studentRequests.id, allocations.studentRequestId))
      .where(inArray(allocations.status, ['WITH_STUDENT', 'HANDED_OVER', 'RETURNED']))
      .orderBy(asc(studentRequests.dueAt)),
    deps.db
      .select({
        ...details,
        id: problems.id,
        quantity: problems.quantity,
        source: problems.source,
        note: problems.note,
      })
      .from(problems)
      .innerJoin(historyLines, eq(historyLines.id, problems.historyLineId))
      .innerJoin(users, eq(users.id, historyLines.fromResponsibleId))
      .innerJoin(labs, eq(labs.id, problems.labId))
      .innerJoin(items, eq(items.id, problems.itemId))
      .leftJoin(problemResolutions, eq(problemResolutions.problemId, problems.id))
      .where(
        and(
          eq(users.role, 'STUDENT'),
          isNull(problemResolutions.id),
          inArray(problems.source, ['AUDIT_MISSING', 'RETURN_MISSING_OR_DAMAGED']),
        ),
      ),
  ]);
  const now = nowOf(deps);
  return [
    ...incidents.map((r) => ({
      ...r,
      due: null,
      label: r.source === 'AUDIT_MISSING' || r.note?.startsWith('Missing:') ? 'Missing' : 'Damaged',
    })),
    ...loans.map((r) => ({
      ...r,
      label:
        r.status === 'RETURNED'
          ? 'Awaiting inspection'
          : r.status === 'HANDED_OVER'
            ? 'Awaiting acceptance'
            : r.due && r.due < now
              ? 'Overdue'
              : 'With student',
    })),
  ];
}
