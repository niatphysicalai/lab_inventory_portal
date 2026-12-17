/**
 * Central Manager Problem resolution: list Open/Resolved problems and resolve with a required note
 * (REPAIRED, WRITTEN_OFF, or DISMISSED). Uses the append-only `problem_resolutions` table so
 * `problems` stays immutable.
 */
import { and, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import type { AuthContext } from '@/contracts/auth/context';
import type { ProblemSource } from '@/contracts/domain/enums';
import {
  allocations,
  historyLines,
  items,
  labs,
  problemResolutions,
  problems,
  users,
} from '@/server/db/schema';
import type { DbExecutor } from '@/server/repositories';
import { runCommand } from '@/server/services/shared/command';
import { requirePermission, type ServiceDeps } from '@/server/services/shared/context';
import { ServiceError, forbidden, notFound } from '@/server/services/shared/errors';
import { parseInput } from '@/server/services/shared/mappers';
import { newCorrelationId } from '@/server/services/shared/transition';

export const RESOLUTION_KINDS = ['REPAIRED', 'WRITTEN_OFF', 'DISMISSED'] as const;
export type ResolutionKind = (typeof RESOLUTION_KINDS)[number];

export const ResolveProblemInput = z.object({
  resolutionKind: z.enum(RESOLUTION_KINDS),
  note: z.string().trim().min(1, 'Write a short resolution note.').max(500),
});

export interface ProblemWithResolutionRow {
  id: string;
  source: ProblemSource;
  reportedAt: string;
  quantity: number;
  note: string | null;
  item: { id: string; name: string };
  lab: { id: string; name: string } | null;
  reportedBy: { id: string; name: string };
  itemHistoryHref: string;
  resolution: {
    kind: ResolutionKind;
    note: string;
    resolvedAt: string;
    resolvedBy: { id: string; name: string };
  } | null;
}

export async function countOpenProblems(db: DbExecutor): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(problems)
    .leftJoin(problemResolutions, eq(problemResolutions.problemId, problems.id))
    .where(isNull(problemResolutions.id));
  return row?.n ?? 0;
}

export async function listProblemsWithResolution(
  db: DbExecutor,
  filter: {
    tab: 'OPEN' | 'RESOLVED';
    labId?: string;
    source?: ProblemSource;
    page: number;
    pageSize: number;
  },
): Promise<{
  rows: ProblemWithResolutionRow[];
  total: number;
  openCount: number;
  resolvedCount: number;
}> {
  const reporter = alias(users, 'reporter');
  const resolver = alias(users, 'resolver');

  const baseConditions = [
    filter.labId ? eq(problems.labId, filter.labId) : undefined,
    filter.source ? eq(problems.source, filter.source) : undefined,
  ].filter((c) => c !== undefined);

  const [counts] = await db
    .select({
      openCount: sql<number>`count(*) filter (where ${problemResolutions.id} is null)::int`,
      resolvedCount: sql<number>`count(*) filter (where ${problemResolutions.id} is not null)::int`,
    })
    .from(problems)
    .leftJoin(problemResolutions, eq(problemResolutions.problemId, problems.id))
    .where(baseConditions.length ? and(...baseConditions) : undefined);

  const tabCondition =
    filter.tab === 'OPEN' ? isNull(problemResolutions.id) : isNotNull(problemResolutions.id);

  const raw = await db
    .select({
      problem: problems,
      itemName: items.name,
      labName: labs.name,
      reporterName: reporter.name,
      resolution: problemResolutions,
      resolverName: resolver.name,
    })
    .from(problems)
    .innerJoin(items, eq(items.id, problems.itemId))
    .leftJoin(labs, eq(labs.id, problems.labId))
    .innerJoin(reporter, eq(reporter.id, problems.reportedById))
    .leftJoin(problemResolutions, eq(problemResolutions.problemId, problems.id))
    .leftJoin(resolver, eq(resolver.id, problemResolutions.resolvedById))
    .where(and(tabCondition, ...baseConditions))
    .orderBy(desc(problems.reportedAt))
    .limit(filter.pageSize)
    .offset((filter.page - 1) * filter.pageSize);

  const total = filter.tab === 'OPEN' ? (counts?.openCount ?? 0) : (counts?.resolvedCount ?? 0);

  return {
    rows: raw.map((r) => ({
      id: r.problem.id,
      source: r.problem.source,
      reportedAt: r.problem.reportedAt.toISOString(),
      quantity: r.problem.quantity,
      note: r.problem.note,
      item: { id: r.problem.itemId, name: r.itemName },
      lab: r.problem.labId && r.labName ? { id: r.problem.labId, name: r.labName } : null,
      reportedBy: { id: r.problem.reportedById, name: r.reporterName },
      itemHistoryHref: `/cm/items/${r.problem.itemId}`,
      resolution: r.resolution
        ? {
            kind: r.resolution.resolutionKind as ResolutionKind,
            note: r.resolution.note,
            resolvedAt: r.resolution.resolvedAt.toISOString(),
            resolvedBy: {
              id: r.resolution.resolvedById,
              name: r.resolverName ?? 'Central Manager',
            },
          }
        : null,
    })),
    total,
    openCount: counts?.openCount ?? 0,
    resolvedCount: counts?.resolvedCount ?? 0,
  };
}

export const problemResolutionService = {
  resolve(deps: ServiceDeps, ctx: AuthContext, problemId: string, input: unknown, key: string) {
    return runCommand<{ problemId: string; resolutionKind: ResolutionKind }>(
      deps,
      ctx,
      {
        name: 'problem.resolve',
        idempotencyKey: key,
        input: { problemId, input },
        guard: () => {
          requirePermission(ctx, 'problems.read');
          if (ctx.role !== 'CENTRAL_MANAGER') throw forbidden();
        },
      },
      async (tx, now) => {
        const { resolutionKind, note } = parseInput(ResolveProblemInput, input);
        const [problem] = await tx.select().from(problems).where(eq(problems.id, problemId));
        if (!problem) throw notFound('this problem');

        const [existing] = await tx
          .select({ id: problemResolutions.id })
          .from(problemResolutions)
          .where(eq(problemResolutions.problemId, problemId));
        if (existing)
          throw new ServiceError('ITEM_CHANGED', 'This problem has already been resolved.');

        await tx.insert(problemResolutions).values({
          problemId: problem.id,
          resolutionKind,
          note,
          resolvedById: ctx.userId,
          resolvedAt: now,
        });

        // If marked Repaired and the allocation is currently FLAGGED, restore it to active stock.
        if (resolutionKind === 'REPAIRED') {
          const [alloc] = await tx
            .select()
            .from(allocations)
            .where(eq(allocations.id, problem.allocationId))
            .for('update');
          if (alloc && alloc.status === 'FLAGGED') {
            const targetLab = alloc.labId
              ? (await tx.select().from(labs).where(eq(labs.id, alloc.labId)))[0]
              : null;
            const nextStatus =
              targetLab && targetLab.labAssociateId ? 'IN_LAB' : 'WITH_CENTRAL_MANAGER';
            const nextResponsible =
              nextStatus === 'IN_LAB' ? targetLab!.labAssociateId! : ctx.userId;
            await tx
              .update(allocations)
              .set({
                status: nextStatus,
                responsibleUserId: nextResponsible,
                labId: nextStatus === 'IN_LAB' ? targetLab!.id : null,
                destinationLabId: null,
                shipmentId: null,
                studentRequestId: null,
                studentId: null,
                version: alloc.version + 1,
                updatedAt: now,
              })
              .where(eq(allocations.id, alloc.id));

            await tx.insert(historyLines).values({
              itemId: alloc.itemId,
              allocationId: alloc.id,
              eventType: 'ACCEPTED',
              fromStatus: 'FLAGGED',
              toStatus: nextStatus,
              quantity: alloc.quantity,
              fromLabId: alloc.labId,
              toLabId: nextStatus === 'IN_LAB' ? targetLab!.id : null,
              fromResponsibleId: alloc.responsibleUserId,
              toResponsibleId: nextResponsible,
              actorId: ctx.userId,
              note: `Problem resolved (Repaired): ${note}`,
              correlationId: newCorrelationId(),
              occurredAt: now,
            });
          }
        }

        return { problemId: problem.id, resolutionKind };
      },
    );
  },
};
