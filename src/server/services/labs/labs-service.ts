/**
 * Lab management (FR-02, FR-03, FR-19 Labs, W7 – W9). Central Manager only. Labs are never deleted.
 */
import type { AuthContext } from '@/contracts/auth/context';
import { ListQuery, type ApiList } from '@/contracts/api/common';
import type { HistoryLineView } from '@/contracts/api/stock';
import { lineView } from '@/server/services/stock/stock-service';
import {
  AssignLabStaffRequest,
  CreateLabRequest,
  LabLifecycleCommand,
  LabListQuery,
  UpdateLabRequest,
  type LabDetail,
  type LabSummary,
} from '@/contracts/api/labs';
import type { Lab } from '@/contracts/domain/entities';
import { istDay } from '@/domain/time';
import {
  assertCanBeginDeactivation,
  assertCanReactivate,
  type ClosureBlocker,
} from '@/domain/labs/lifecycle';
import { raiseAlert } from '@/server/alerts/alerts';
import {
  labsRepository,
  usersRepository,
  ConflictError,
  type DbExecutor,
  type LabRow,
} from '@/server/repositories';
import {
  listHistory,
  listLabSummaries,
  listStockRows,
  type LabSummaryRecord,
} from '@/server/repositories/read';
import { runCommand } from '@/server/services/shared/command';
import { nowOf, requirePermission, type ServiceDeps } from '@/server/services/shared/context';
import { ServiceError, notFound } from '@/server/services/shared/errors';
import { labEntity, parseInput, toList } from '@/server/services/shared/mappers';
import { lockLabs, newCorrelationId } from '@/server/services/shared/transition';
import { blockersFor, finishDeactivationIfClear } from '@/server/services/labs/closure';
import { reassignLabHoldings } from '@/server/services/labs/reassign';

const summary = (r: LabSummaryRecord): LabSummary => ({
  id: r.id,
  name: r.name,
  collegeName: r.collegeName,
  location: r.location,
  lifecycle: r.lifecycle,
  labAssociate: r.labAssociate,
  instructor: r.instructor,
  itemCount: r.itemCount,
  latestAuditDate: r.latestAuditDate,
  dayClosedToday: r.dayClosedToday,
  version: r.version,
});

async function lockLabForUpdate(
  tx: DbExecutor,
  id: string,
  expectedVersion?: number,
): Promise<LabRow> {
  const lab = (await lockLabs(tx, [id], 'update')).get(id);
  if (!lab) throw notFound('this lab');
  if (expectedVersion !== undefined && lab.version !== expectedVersion)
    throw new ConflictError('This lab has changed since it was read.', lab.version);
  return lab;
}

/** Checks a person can be assigned in the given role (active, right role, LA not on another lab). */
async function checkAssignable(
  tx: DbExecutor,
  personId: string,
  role: 'LAB_ASSOCIATE' | 'INSTRUCTOR',
  labId: string,
) {
  const person = await usersRepository.findById(tx, personId);
  const label = role === 'LAB_ASSOCIATE' ? 'Lab Associate' : 'Instructor';
  if (!person || person.role !== role)
    throw new ServiceError('VALIDATION_FAILED', `Choose a ${label}.`, {
      fieldErrors: [
        {
          path: role === 'LAB_ASSOCIATE' ? 'labAssociateId' : 'instructorId',
          message: `This person is not a ${label}.`,
        },
      ],
    });
  if (person.status !== 'ACTIVE')
    throw new ServiceError(
      'VALIDATION_FAILED',
      `${person.name} is deactivated and can't be assigned.`,
    );
  if (role === 'LAB_ASSOCIATE') {
    const labs = await labsRepository.labIdsForStaff(tx, personId);
    const otherId = labs.find((id) => id !== labId);
    if (otherId) {
      const other = await labsRepository.findById(tx, otherId);
      throw new ServiceError(
        'DUPLICATE',
        `${person.name} is already the Lab Associate of ${other?.name ?? 'another lab'}. Each Lab Associate looks after one lab.`,
        {
          action: 'Replace them on their current lab first, or choose someone else.',
          fieldErrors: [
            {
              path: 'labAssociateId',
              message: `Already assigned to ${other?.name ?? 'another lab'}.`,
            },
          ],
        },
      );
    }
  }
  return person;
}

export interface AssignStaffResult extends Lab {
  reassigned: { allocations: number; units: number };
}

export interface ClosingProgress {
  lab: Lab;
  blockers: ClosureBlocker[];
  canFinish: boolean;
}

export const labsService = {
  /* ---------- reads ---------- */

  async list(deps: ServiceDeps, ctx: AuthContext, query: unknown): Promise<ApiList<LabSummary>> {
    requirePermission(ctx, 'lab.read');
    const q = parseInput(LabListQuery, query ?? {});
    const all = await listLabSummaries(
      deps.db,
      { lifecycle: q.lifecycle, q: q.q },
      istDay(nowOf(deps)),
    );
    const start = (q.page - 1) * q.pageSize;
    return toList(all.slice(start, start + q.pageSize).map(summary), all.length, q);
  },

  /** CA-01 lab picker options, with lifecycle and staff, so the UI can show who can receive. */
  async options(deps: ServiceDeps, ctx: AuthContext) {
    requirePermission(ctx, 'lab.read');
    const all = await listLabSummaries(deps.db, {}, istDay(nowOf(deps)));
    return all.map((l) => ({
      id: l.id,
      name: l.name,
      collegeName: l.collegeName,
      lifecycle: l.lifecycle,
      labAssociate: l.labAssociate,
      instructor: l.instructor,
    }));
  },

  async get(deps: ServiceDeps, ctx: AuthContext, id: string): Promise<LabDetail | null> {
    requirePermission(ctx, 'lab.read');
    const [lab] = await listLabSummaries(deps.db, { ids: [id] }, istDay(nowOf(deps)));
    if (!lab) return null;
    const stock = await listStockRows(deps.db, { labId: id }, { page: 1, pageSize: 1000 });
    return { ...summary(lab), collegeKey: lab.collegeKey, allocations: stock.rows };
  },

  /** W8 / FR-03 "monitor Closing progress": what still blocks the lab from finishing deactivation. */
  async closingProgress(
    deps: ServiceDeps,
    ctx: AuthContext,
    id: string,
  ): Promise<ClosingProgress | null> {
    requirePermission(ctx, 'lab.read');
    const lab = await labsRepository.findById(deps.db, id);
    if (!lab) return null;
    const blockers = await blockersFor(deps.db, id);
    return {
      lab: labEntity(lab),
      blockers,
      canFinish: lab.lifecycle === 'CLOSING' && !blockers.length,
    };
  },

  /** FR-19: labs currently Closing, each with its blockers. */
  async listClosing(deps: ServiceDeps, ctx: AuthContext): Promise<ClosingProgress[]> {
    requirePermission(ctx, 'lab.read');
    const labs = (await labsRepository.list(deps.db)).filter((l) => l.lifecycle === 'CLOSING');
    return Promise.all(
      labs.map(async (lab) => {
        const blockers = await blockersFor(deps.db, lab.id);
        return { lab: labEntity(lab), blockers, canFinish: !blockers.length };
      }),
    );
  },

  /** CA-15: permanent history lines that involve the lab (from or to it), newest first. */
  async history(
    deps: ServiceDeps,
    ctx: AuthContext,
    labId: string,
    query: unknown,
  ): Promise<ApiList<HistoryLineView>> {
    requirePermission(ctx, 'lab.read');
    const q = parseInput(ListQuery.pick({ page: true, pageSize: true }), query ?? {});
    const lines = await listHistory(deps.db, { labId });
    const start = (q.page - 1) * q.pageSize;
    return toList(lines.slice(start, start + q.pageSize).map(lineView), lines.length, q);
  },

  /* ---------- commands ---------- */

  create(deps: ServiceDeps, ctx: AuthContext, input: unknown, key: string) {
    return runCommand<Lab>(
      deps,
      ctx,
      {
        name: 'lab.create',
        idempotencyKey: key,
        input,
        guard: () => requirePermission(ctx, 'lab.create'),
      },
      async (tx) => {
        const data = parseInput(CreateLabRequest, input);
        const norm = (v: string | null | undefined) => (v ?? '').trim().toLowerCase();
        // One lab per college (FR-02): same College ID when given, or the same college name (D-029).
        const clash = (await labsRepository.list(tx)).find(
          (l) =>
            (!!data.collegeKey && norm(l.collegeKey) === norm(data.collegeKey)) ||
            norm(l.collegeName) === norm(data.collegeName),
        );
        if (clash)
          throw new ServiceError(
            'DUPLICATE',
            `A lab already exists for this college: ${clash.name}. Each college has one lab.`,
            {
              fieldErrors: [
                {
                  path:
                    data.collegeKey && norm(clash.collegeKey) === norm(data.collegeKey)
                      ? 'collegeKey'
                      : 'collegeName',
                  message: 'A lab already exists for this college.',
                },
              ],
            },
          );
        return labEntity(
          await labsRepository.insert(tx, { ...data, collegeKey: data.collegeKey ?? null }),
        );
      },
    );
  },

  /** FR-02: any detail can change. The college key is on HOLD (Q-21) and is not accepted here. */
  update(deps: ServiceDeps, ctx: AuthContext, id: string, input: unknown, key: string) {
    return runCommand<Lab>(
      deps,
      ctx,
      {
        name: 'lab.update',
        idempotencyKey: key,
        input: { id, input },
        guard: () => requirePermission(ctx, 'lab.update'),
      },
      async (tx) => {
        const { expectedVersion, ...patch } = parseInput(UpdateLabRequest, input);
        await lockLabForUpdate(tx, id, expectedVersion);
        return labEntity(await labsRepository.updateDetails(tx, id, expectedVersion, patch));
      },
    );
  },

  /**
   * Assign or replace the lab's Lab Associate and Instructor (FR-02, W10). When a Lab Associate is
   * replaced by another, everything the outgoing one holds for this lab moves to the incoming one (Q-12).
   * Removing a Lab Associate without a replacement moves nothing (Q-29: allowed, items stay with them).
   */
  assignStaff(deps: ServiceDeps, ctx: AuthContext, id: string, input: unknown, key: string) {
    return runCommand<AssignStaffResult>(
      deps,
      ctx,
      {
        name: 'lab.assignStaff',
        idempotencyKey: key,
        input: { id, input },
        guard: () => requirePermission(ctx, 'lab.assignStaff'),
      },
      async (tx, now) => {
        const req = parseInput(AssignLabStaffRequest, input);
        const lab = await lockLabForUpdate(tx, id, req.expectedVersion);
        if (req.labAssociateId) await checkAssignable(tx, req.labAssociateId, 'LAB_ASSOCIATE', id);
        if (req.instructorId) await checkAssignable(tx, req.instructorId, 'INSTRUCTOR', id);
        const updated = await labsRepository.assignStaff(tx, id, req.expectedVersion, {
          labAssociateId: req.labAssociateId,
          instructorId: req.instructorId,
        });
        let reassigned = { allocations: 0, units: 0 };
        if (lab.labAssociateId && req.labAssociateId && lab.labAssociateId !== req.labAssociateId) {
          requirePermission(ctx, 'staff.reassign');
          reassigned = await reassignLabHoldings(tx, {
            labId: id,
            fromUserId: lab.labAssociateId,
            toUserId: req.labAssociateId,
            actorId: ctx.userId,
            now,
            correlationId: newCorrelationId(),
          });
        }
        return { ...labEntity(updated), reassigned };
      },
    );
  },

  /**
   * L-01 Begin deactivation: Active → Closing, alert the lab's Lab Associate (§9). If nothing blocks
   * (no stock, nothing incoming, no open requests) the lab finishes deactivation at once (decision 2026-12-02).
   */
  beginDeactivation(deps: ServiceDeps, ctx: AuthContext, id: string, input: unknown, key: string) {
    return runCommand<Lab & { blockers: ClosureBlocker[] }>(
      deps,
      ctx,
      {
        name: 'lab.deactivate',
        idempotencyKey: key,
        input: { id, input },
        guard: () => requirePermission(ctx, 'lab.deactivate'),
      },
      async (tx, now) => {
        const { expectedVersion } = parseInput(LabLifecycleCommand, input);
        const lab = await lockLabForUpdate(tx, id, expectedVersion);
        assertCanBeginDeactivation(lab);
        const closing = await labsRepository.setLifecycle(tx, id, expectedVersion, {
          lifecycle: 'CLOSING',
          closingStartedAt: now,
        });
        await raiseAlert(tx, {
          recipientId: closing.labAssociateId,
          type: 'LAB_DEACTIVATION_STARTED',
          subjectType: 'lab',
          subjectId: id,
          now,
        });
        const result = await finishDeactivationIfClear(tx, closing, now);
        return { ...labEntity(result.lab), blockers: result.blockers };
      },
    );
  },

  /** L-03 Reactivate: Deactivated → Active (W9). Closing → Active is not defined (Q-37). */
  reactivate(deps: ServiceDeps, ctx: AuthContext, id: string, input: unknown, key: string) {
    return runCommand<Lab>(
      deps,
      ctx,
      {
        name: 'lab.reactivate',
        idempotencyKey: key,
        input: { id, input },
        guard: () => requirePermission(ctx, 'lab.reactivate'),
      },
      async (tx) => {
        const { expectedVersion } = parseInput(LabLifecycleCommand, input);
        const lab = await lockLabForUpdate(tx, id, expectedVersion);
        assertCanReactivate(lab);
        return labEntity(
          await labsRepository.setLifecycle(tx, id, expectedVersion, {
            lifecycle: 'ACTIVE',
            closingStartedAt: null,
            deactivatedAt: null,
          }),
        );
      },
    );
  },
};
