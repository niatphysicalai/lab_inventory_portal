/**
 * Student borrowing (FR-12 – FR-15, W3, W4) with D-030 four-photo hand-over.
 *
 * Every status change goes through the one state machine (`transition()`, T-06 and T-09 – T-12) inside `runCommand`
 * (idempotency key, one transaction, version checks, one permanent history line per change, first action wins).
 * Authorization comes only from the AuthContext: permission + lab scope, and the state machine re-checks the named
 * actor (the lab's Instructor, the lab's Lab Manager, the student the item was handed to).
 *
 * Instructor and Student borrowing steps run through these same shared services and state machine.
 *
 * Not decided by the PRD and therefore NOT encoded (Q-03): the status after a missing or damaged return. Recording
 * the problem writes a history line and a Problems record; the item stays Returned with the student responsible.
 */
import { eq } from 'drizzle-orm';
import { returnPhotos } from '@/server/db/schema';
import { requireUserPhone } from '@/server/auth/recovery';
import type { AuthContext } from '@/contracts/auth/context';
import type { HistoryLineView } from '@/contracts';
import {
  INVENTORY_STATUS_LABEL,
  PHOTO_POSITIONS,
  REQUEST_STATUS_LABEL,
  type InventoryStatus,
  type PhotoPosition,
} from '@/contracts/domain/enums';
import { inLabScope } from '@/domain/inventory/transitions';
import {
  ConflictError,
  historyRepository,
  problemsRepository,
  type AllocationRow,
  type DbExecutor,
  type LabRow,
} from '@/server/repositories';
import {
  borrowingRepository,
  type StudentRequestRow,
} from '@/server/repositories/borrowing/borrowing';
import { assertPhoto } from '@/server/services/movement/shared';
import { runCommand } from '@/server/services/shared/command';
import {
  actorOf,
  requireLabScope,
  requirePermission,
  type ServiceDeps,
} from '@/server/services/shared/context';
import { ServiceError, forbidden, notFound } from '@/server/services/shared/errors';
import { iso, isoRequired, parseInput } from '@/server/services/shared/mappers';
import { lockLabs, newCorrelationId, transition } from '@/server/services/shared/transition';
import {
  AcceptReturnInput,
  ApproveInput,
  BorrowingListQuery,
  CancelHandOverInput,
  CreateStudentRequestInput,
  HandOverInput,
  RejectInput,
  ReturnProblemInput,
  StudentStepInput,
} from '@/server/services/borrowing/schemas';
import {
  PHOTO_POSITION_LABEL,
  type AcceptReturnResult,
  type BorrowingList,
  type BorrowingRequestDetail,
  type BorrowingRequestSummary,
  type HandOverResult,
  type ReturnProblemResult,
} from '@/data-access/views-lm-borrowing';

const photoUrl = (id: string) => `/api/v1/photos/${id}`;
const sum = (rows: { quantity: number }[]) => rows.reduce((s, r) => s + r.quantity, 0);

/** Statuses in which a request's units are still out of the shelf (reserved, handed over or with the student). */
const OPEN_LOAN_STATUSES: InventoryStatus[] = [
  'RESERVED_FOR_STUDENT',
  'HANDED_OVER',
  'WITH_STUDENT',
  'RETURNED',
];

/* ------------------------------ guards (inside the transaction) ------------------------------ */

async function lockRequestOrNotFound(tx: DbExecutor, id: string) {
  const req = await borrowingRepository.lockRequest(tx, id);
  if (!req) throw notFound('this request');
  return req;
}

function checkVersion(req: StudentRequestRow, expected: number | undefined) {
  if (expected !== undefined && req.version !== expected)
    throw new ConflictError('This request has changed since it was read.', req.version);
}

/** A student acts only on their own requests at their own college's lab (works while the lab is Closing, W8.2). */
function requireOwnRequest(ctx: AuthContext, req: StudentRequestRow) {
  const scope = ctx.labScope;
  if (
    ctx.role !== 'STUDENT' ||
    req.studentId !== ctx.userId ||
    scope.kind !== 'STUDENT_LAB' ||
    scope.labId !== req.labId
  )
    throw notFound('this request');
}

async function lockLab(tx: DbExecutor, labId: string): Promise<LabRow> {
  const lab = (await lockLabs(tx, [labId], 'share')).get(labId);
  if (!lab) throw notFound('the lab');
  return lab;
}

function alreadyDecided(req: StudentRequestRow): never {
  throw new ServiceError(
    'ITEM_CHANGED',
    `This request is already ${REQUEST_STATUS_LABEL[req.status]}, so it can't be decided again.`,
    { action: 'Refresh to see the current decision.' },
  );
}

/** The one Lab Manager lab from the session (never from input). */
function lmLabId(ctx: AuthContext): string {
  const actor = actorOf(ctx);
  const labId = actor.labIds === 'ALL' ? undefined : actor.labIds[0];
  if (!labId) throw new ServiceError('FORBIDDEN', 'You are not assigned to a lab.');
  return labId;
}

/* ------------------------------ read models ------------------------------ */

type ListedRow = Awaited<ReturnType<typeof borrowingRepository.listRequests>>[number];

async function summarize(db: DbExecutor, rows: ListedRow[]): Promise<BorrowingRequestSummary[]> {
  const ids = rows.map((r) => r.request.id);
  const [allocs, times, problems] = await Promise.all([
    borrowingRepository.allocationsForRequests(db, ids),
    borrowingRepository.eventTimes(db, ids),
    borrowingRepository.returnProblemsFor(db, ids),
  ]);
  const time = (id: string, event: string) => {
    const t = times.find((x) => x.requestId === id && x.eventType === event);
    return t ? t.at.toISOString() : null;
  };
  return rows.map(
    ({
      request: r,
      labName,
      itemName,
      serialOrTag,
      unitCostPaise,
      isConsumable,
      studentName,
      studentNumber,
      instructorName,
    }) => {
      const units: Partial<Record<InventoryStatus, number>> = {};
      for (const a of allocs.filter((x) => x.studentRequestId === r.id))
        units[a.status] = (units[a.status] ?? 0) + a.quantity;
      return {
        id: r.id,
        version: r.version,
        status: r.status,
        lab: { id: r.labId, name: labName },
        student: { id: r.studentId, name: studentName, studentNumber },
        item: { id: r.itemId, name: itemName, serialOrTag, unitCostPaise, isConsumable },
        quantity: r.quantity,
        reason: r.reason,
        instructor:
          r.instructorId && instructorName ? { id: r.instructorId, name: instructorName } : null,
        requestedAt: isoRequired(r.createdAt),
        approvedAt: r.status === 'REJECTED' ? null : iso(r.decidedAt),
        dueAt: iso(r.dueAt),
        isOverdue: Boolean(
          r.dueAt && r.dueAt.getTime() < Date.now() && (units.WITH_STUDENT ?? 0) > 0,
        ),
        units,
        handedOverAt: time(r.id, 'HANDED_OVER'),
        returnStartedAt: time(r.id, 'RETURN_STARTED'),
        problemRecorded: problems.some((p) => p.requestId === r.id),
      };
    },
  );
}

async function historyViews(db: DbExecutor, requestId: string): Promise<HistoryLineView[]> {
  const rows = await borrowingRepository.historyForRequest(db, requestId);
  return rows.map(({ line, actorName, fromName, toName }) => ({
    id: line.id,
    occurredAt: line.occurredAt.toISOString(),
    eventType: line.eventType,
    actorId: line.actorId,
    itemId: line.itemId,
    allocationId: line.allocationId,
    quantity: line.quantity,
    fromStatus: line.fromStatus,
    toStatus: line.toStatus,
    fromResponsibleId: line.fromResponsibleId,
    toResponsibleId: line.toResponsibleId,
    fromLabId: line.fromLabId,
    toLabId: line.toLabId,
    note: line.note,
    photoId: line.photoId,
    shipmentId: line.shipmentId,
    studentRequestId: line.studentRequestId,
    auditId: line.auditId,
    correlationId: line.correlationId,
    actor: { id: line.actorId, name: actorName },
    ...(line.fromResponsibleId && fromName
      ? { fromResponsible: { id: line.fromResponsibleId, name: fromName } }
      : {}),
    ...(line.toResponsibleId && toName
      ? { toResponsible: { id: line.toResponsibleId, name: toName } }
      : {}),
    ...(line.photoId ? { photoUrl: photoUrl(line.photoId) } : {}),
  }));
}

/* ------------------------------ service ------------------------------ */

export const borrowingService = {
  /* ---------- Student (FR-12) — shared operation; Student screens are a later module ---------- */

  createRequest(deps: ServiceDeps, ctx: AuthContext, input: unknown, key: string) {
    return runCommand(
      deps,
      ctx,
      {
        name: 'studentRequest.create',
        idempotencyKey: key,
        input,
        guard: () => requirePermission(ctx, 'studentRequest.create'),
      },
      async (tx, now) => {
        const req = parseInput(CreateStudentRequestInput, input);
        await requireUserPhone(tx, ctx.userId);
        const scope = ctx.labScope;
        if (scope.kind !== 'STUDENT_LAB' || !scope.labId)
          throw new ServiceError('NOT_FOUND', 'Your college has no lab yet.');
        const lab = await lockLab(tx, scope.labId);
        if (lab.lifecycle !== 'ACTIVE' || !scope.labActive)
          throw new ServiceError('LAB_NOT_ACTIVE', `${lab.name} is not active.`);
        const available = await borrowingRepository.inLabUnits(tx, lab.id, req.itemId);
        if (available === 0)
          throw new ServiceError('NOT_FOUND', 'This item is not In lab at your lab.', {
            action: 'Choose an item that is In lab.',
          });
        if (req.quantity > available)
          throw new ServiceError('VALIDATION_FAILED', `Only ${available} are In lab.`, {
            action: `Ask for ${available} or fewer.`,
            fieldErrors: [{ path: 'quantity', message: `At most ${available}.` }],
          });
        // A request reserves nothing until the Instructor approves it (FR-12).
        const row = await borrowingRepository.insertRequest(tx, {
          studentId: ctx.userId,
          labId: lab.id,
          itemId: req.itemId,
          quantity: req.quantity,
          reason: req.reason,
          status: 'WAITING',
          createdAt: now,
        });
        return { requestId: row.id, status: row.status, version: row.version };
      },
    );
  },

  /** FR-12: the student can cancel until it is approved. */
  cancelRequest(
    deps: ServiceDeps,
    ctx: AuthContext,
    requestId: string,
    input: unknown,
    key: string,
  ) {
    return runCommand(
      deps,
      ctx,
      {
        name: 'studentRequest.cancel',
        idempotencyKey: key,
        input: { requestId, input },
        guard: () => requirePermission(ctx, 'studentRequest.cancelOwn'),
      },
      async (tx) => {
        const { version } = parseInput(StudentStepInput, input ?? {});
        const req = await lockRequestOrNotFound(tx, requestId);
        requireOwnRequest(ctx, req);
        if (req.status !== 'WAITING')
          throw new ServiceError(
            'ITEM_CHANGED',
            `This request is already ${REQUEST_STATUS_LABEL[req.status]}, so it can't be cancelled.`,
          );
        checkVersion(req, version);
        const row = await borrowingRepository.updateRequest(tx, req.id, req.version, {
          status: 'CANCELLED',
        });
        return { requestId: row.id, status: row.status, version: row.version };
      },
    );
  },

  /* ---------- Instructor (FR-13, T-06) — shared operation; Instructor screens are a later module ---------- */

  approve(deps: ServiceDeps, ctx: AuthContext, requestId: string, input: unknown, key: string) {
    return runCommand(
      deps,
      ctx,
      {
        name: 'studentRequest.approve',
        idempotencyKey: key,
        input: { requestId, input },
        guard: () => requirePermission(ctx, 'studentRequest.decide'),
      },
      async (tx, now) => {
        const { version, dueDate } = parseInput(ApproveInput, input ?? {});
        const req = await lockRequestOrNotFound(tx, requestId);
        requireLabScope(ctx, req.labId, 'this request');
        if (req.status !== 'WAITING') alreadyDecided(req);
        checkVersion(req, version);
        const lab = await lockLab(tx, req.labId);
        if (lab.instructorId !== ctx.userId) throw forbidden();

        // Revalidate availability now, with the In lab units locked: two approvals racing for the last units
        // run one after the other, and the second sees what the first reserved (first wins).
        const shelf = await borrowingRepository.lockInLab(tx, lab.id, req.itemId);
        const available = sum(shelf);
        if (available < req.quantity)
          throw new ServiceError(
            'ITEM_CHANGED',
            available === 0
              ? 'None of this item is In lab now, so this request can’t be approved.'
              : `Only ${available} of this item are In lab now, so ${req.quantity} can’t be set aside.`,
            {
              action: 'Refresh the page. The student can send a new request for what is available.',
            },
          );

        const actor = actorOf(ctx);
        const correlationId = newCorrelationId();
        let left = req.quantity;
        for (const a of shelf) {
          if (left === 0) break;
          const take = Math.min(left, a.quantity);
          await transition(tx, {
            action: 'APPROVE_FOR_STUDENT',
            actor,
            allocationId: a.id,
            expectedVersion: a.version,
            quantity: take,
            sourceLab: lab,
            studentRequest: { id: req.id, studentId: req.studentId, labId: lab.id },
            correlationId,
            now,
          });
          left -= take;
        }
        const row = await borrowingRepository.updateRequest(tx, req.id, req.version, {
          status: 'APPROVED',
          instructorId: ctx.userId,
          decidedAt: now,
          dueAt: dueDate ? new Date(`${dueDate}T23:59:59+05:30`) : null,
        });
        return {
          requestId: row.id,
          status: row.status,
          version: row.version,
          reserved: req.quantity,
        };
      },
    );
  },

  /** FR-13: a rejection needs a short note the student can see; it reserves nothing. */
  reject(deps: ServiceDeps, ctx: AuthContext, requestId: string, input: unknown, key: string) {
    return runCommand(
      deps,
      ctx,
      {
        name: 'studentRequest.reject',
        idempotencyKey: key,
        input: { requestId, input },
        guard: () => requirePermission(ctx, 'studentRequest.decide'),
      },
      async (tx, now) => {
        const { version, note } = parseInput(RejectInput, input ?? {});
        const req = await lockRequestOrNotFound(tx, requestId);
        requireLabScope(ctx, req.labId, 'this request');
        if (req.status !== 'WAITING') alreadyDecided(req);
        checkVersion(req, version);
        const lab = await lockLab(tx, req.labId);
        if (lab.instructorId !== ctx.userId) throw forbidden();
        const row = await borrowingRepository.updateRequest(tx, req.id, req.version, {
          status: 'REJECTED',
          instructorId: ctx.userId,
          decisionNote: note,
          decidedAt: now,
        });
        return { requestId: row.id, status: row.status, version: row.version };
      },
    );
  },

  /* ---------- Lab Manager hand-over (FR-14, T-09, D-030 four photos) ---------- */

  handOver(deps: ServiceDeps, ctx: AuthContext, requestId: string, input: unknown, key: string) {
    return runCommand<HandOverResult>(
      deps,
      ctx,
      {
        name: 'studentRequest.handOver',
        idempotencyKey: key,
        input: { requestId, input },
        guard: () => requirePermission(ctx, 'handover.perform'),
      },
      async (tx, now) => {
        const { version, photos } = parseInput(HandOverInput, input ?? {});
        const req = await lockRequestOrNotFound(tx, requestId);
        requireLabScope(ctx, req.labId, 'this request');
        if (req.status === 'WAITING')
          throw new ServiceError(
            'TRANSITION_NOT_ALLOWED',
            'The Instructor has not approved this request yet, so it can’t be handed over.',
            { action: 'Wait for the Instructor’s approval.' },
          );
        if (req.status === 'REJECTED' || req.status === 'CANCELLED')
          throw new ServiceError(
            'TRANSITION_NOT_ALLOWED',
            `This request was ${REQUEST_STATUS_LABEL[req.status].toLowerCase()}, so nothing can be handed over.`,
          );
        if (req.status !== 'APPROVED')
          throw new ServiceError('ITEM_CHANGED', 'This request was already handed over.', {
            action: 'Refresh the page to see it under “Waiting for the student to accept”.',
          });
        checkVersion(req, version);

        const missing = PHOTO_POSITIONS.filter((p) => !photos[p]);
        if (missing.length)
          throw new ServiceError(
            'PHOTO_REQUIRED',
            `Four photos are needed to hand over this item. Still missing: ${missing.map((p) => PHOTO_POSITION_LABEL[p]).join(', ')}.`,
            { action: 'Take or choose a photo for each missing side, then try again.' },
          );
        const ids = PHOTO_POSITIONS.map((p) => photos[p] as string);
        if (new Set(ids).size !== ids.length)
          throw new ServiceError('VALIDATION_FAILED', 'The same photo is used for two positions.', {
            action: 'Take a separate photo of each side.',
          });

        const lab = await lockLab(tx, req.labId);
        const reserved = (
          await borrowingRepository.lockForRequest(tx, req.id, ['RESERVED_FOR_STUDENT'])
        ).filter((a) => a.labId === lab.id);
        if (sum(reserved) !== req.quantity)
          throw new ServiceError(
            'ITEM_CHANGED',
            'The items set aside for this request have changed.',
            { action: 'Refresh the page to see the current status.' },
          );

        for (const id of ids) await assertPhoto(tx, id, 'HAND_OVER', ctx.userId);
        if ((await borrowingRepository.photosAlreadyInHandover(tx, ids)).length)
          throw new ServiceError(
            'VALIDATION_FAILED',
            'This photo is already used on another record.',
            {
              action: 'Take or choose a new photo for this item.',
            },
          );
        const rows = await borrowingRepository.photosByIds(tx, ids);
        if (new Set(rows.map((r) => r.sha256)).size !== ids.length)
          throw new ServiceError('VALIDATION_FAILED', 'Two of the photos are the same image.', {
            action: 'Take each photo from a different side of the item.',
          });
        const actor = actorOf(ctx);
        const correlationId = newCorrelationId();
        for (const a of reserved)
          await transition(tx, {
            action: 'HAND_OVER',
            actor,
            allocationId: a.id,
            expectedVersion: a.version,
            evidence: { photoId: photos.FRONT! },
            sourceLab: lab,
            correlationId,
            now,
          });

        await borrowingRepository.insertHandoverPhotos(
          tx,
          PHOTO_POSITIONS.map((position: PhotoPosition) => ({
            studentRequestId: req.id,
            photoId: photos[position] as string,
            position,
            attachedById: ctx.userId,
            createdAt: now,
          })),
        );
        await borrowingRepository.updateRequest(tx, req.id, req.version, { status: 'HANDED_OVER' });
        return { requestId: req.id, quantity: req.quantity, status: 'HANDED_OVER' as const };
      },
    );
  },

  /** Reclaims items stuck in HANDED_OVER when a student never accepted them in the portal. */
  cancelHandOver(
    deps: ServiceDeps,
    ctx: AuthContext,
    requestId: string,
    input: unknown,
    key: string,
  ) {
    return runCommand<{ requestId: string; status: 'CANCELLED'; version: number }>(
      deps,
      ctx,
      {
        name: 'studentRequest.cancelHandOver',
        idempotencyKey: key,
        input: { requestId, input },
        guard: () => requirePermission(ctx, 'handover.perform'),
      },
      async (tx, now) => {
        const { version, note } = parseInput(CancelHandOverInput, input ?? {});
        const req = await lockRequestOrNotFound(tx, requestId);
        requireLabScope(ctx, req.labId, 'this request');
        if (req.status !== 'HANDED_OVER')
          throw new ServiceError(
            'TRANSITION_NOT_ALLOWED',
            'Only a handed-over request waiting for student acceptance can be cancelled.',
          );
        checkVersion(req, version);
        const lab = await lockLab(tx, req.labId);
        const handed = (
          await borrowingRepository.lockForRequest(tx, req.id, ['HANDED_OVER'])
        ).filter((a) => a.labId === lab.id);
        if (!handed.length)
          throw new ServiceError(
            'ITEM_CHANGED',
            'The student already accepted or status changed.',
            {
              action: 'Refresh the page to see the current status.',
            },
          );
        const actor = actorOf(ctx);
        const correlationId = newCorrelationId();
        for (const a of handed)
          await transition(tx, {
            action: 'CANCEL_HANDOVER',
            actor,
            allocationId: a.id,
            expectedVersion: a.version,
            evidence: { note },
            sourceLab: lab,
            correlationId,
            now,
          });
        const row = await borrowingRepository.updateRequest(tx, req.id, req.version, {
          status: 'CANCELLED',
          decisionNote: note,
        });
        return { requestId: row.id, status: 'CANCELLED' as const, version: row.version };
      },
    );
  },

  /* ---------- Student accepts (FR-14, T-10) and starts a return (FR-15, T-11) — shared operations ---------- */

  studentAccept(
    deps: ServiceDeps,
    ctx: AuthContext,
    requestId: string,
    input: unknown,
    key: string,
  ) {
    return runCommand(
      deps,
      ctx,
      {
        name: 'studentRequest.accept',
        idempotencyKey: key,
        input: { requestId, input },
        guard: () => requirePermission(ctx, 'handover.accept'),
      },
      async (tx, now) => {
        const { version } = parseInput(StudentStepInput, input ?? {});
        const req = await lockRequestOrNotFound(tx, requestId);
        requireOwnRequest(ctx, req);
        checkVersion(req, version);
        const handed = await borrowingRepository.lockForRequest(tx, req.id, ['HANDED_OVER']);
        if (req.status !== 'HANDED_OVER' || !handed.length)
          throw new ServiceError(
            'ITEM_CHANGED',
            'Nothing from this request is waiting for you to accept.',
          );
        const lab = await lockLab(tx, req.labId);
        const actor = actorOf(ctx);
        const correlationId = newCorrelationId();
        for (const a of handed)
          await transition(tx, {
            action: 'STUDENT_ACCEPT',
            actor,
            allocationId: a.id,
            expectedVersion: a.version,
            sourceLab: lab,
            correlationId,
            now,
          });
        return { requestId: req.id, quantity: sum(handed) };
      },
    );
  },

  startReturn(deps: ServiceDeps, ctx: AuthContext, requestId: string, input: unknown, key: string) {
    return runCommand(
      deps,
      ctx,
      {
        name: 'studentRequest.startReturn',
        idempotencyKey: key,
        input: { requestId, input },
        guard: () => requirePermission(ctx, 'return.start'),
      },
      async (tx, now) => {
        const { version } = parseInput(StudentStepInput, input ?? {});
        const req = await lockRequestOrNotFound(tx, requestId);
        requireOwnRequest(ctx, req);
        checkVersion(req, version);
        const held = await borrowingRepository.lockForRequest(tx, req.id, ['WITH_STUDENT']);
        if (!held.length)
          throw new ServiceError('ITEM_CHANGED', 'You are not holding anything from this request.');
        const lab = await lockLab(tx, req.labId);
        const actor = actorOf(ctx);
        const correlationId = newCorrelationId();
        for (const a of held)
          await transition(tx, {
            action: 'START_RETURN',
            actor,
            allocationId: a.id,
            expectedVersion: a.version,
            sourceLab: lab,
            correlationId,
            now,
          });
        return { requestId: req.id, quantity: sum(held) };
      },
    );
  },

  /* ---------- Lab Manager takes back (FR-15, T-12; four photos, optional note) ---------- */

  acceptReturn(
    deps: ServiceDeps,
    ctx: AuthContext,
    requestId: string,
    input: unknown,
    key: string,
  ) {
    return runCommand<AcceptReturnResult>(
      deps,
      ctx,
      {
        name: 'studentRequest.acceptReturn',
        idempotencyKey: key,
        input: { requestId, input },
        guard: () => requirePermission(ctx, 'return.accept'),
      },
      async (tx, now) => {
        const { version, photos, note } = parseInput(AcceptReturnInput, input ?? {});
        const req = await lockRequestOrNotFound(tx, requestId);
        requireLabScope(ctx, req.labId, 'this request');
        checkVersion(req, version);
        const lab = await lockLab(tx, req.labId);
        const returned = (
          await borrowingRepository.lockForRequest(tx, req.id, ['RETURNED'])
        ).filter((a) => a.labId === lab.id);
        if (!returned.length)
          throw new ServiceError(
            'ITEM_CHANGED',
            'Nothing from this request is waiting for a return check.',
            {
              action: 'Refresh the page to see its current status.',
            },
          );
        const ids = PHOTO_POSITIONS.map((p) => photos[p]);
        for (const id of ids) await assertPhoto(tx, id, 'RETURN', ctx.userId);
        const rows = await borrowingRepository.photosByIds(tx, ids);
        if (new Set(rows.map((r) => r.sha256)).size !== PHOTO_POSITIONS.length)
          throw new ServiceError('VALIDATION_FAILED', 'Take a different photo of each side.');
        await tx.insert(returnPhotos).values(
          PHOTO_POSITIONS.map((position) => ({
            studentRequestId: req.id,
            position,
            photoId: photos[position],
            attachedById: ctx.userId,
            createdAt: now,
          })),
        );
        const photoId = photos.FRONT;
        const actor = actorOf(ctx);
        const correlationId = newCorrelationId();
        for (const a of returned)
          await transition(tx, {
            action: 'ACCEPT_RETURN',
            actor,
            allocationId: a.id,
            expectedVersion: a.version,
            evidence: { photoId, note: note || null },
            sourceLab: lab,
            correlationId,
            now,
          });
        // Student request lifecycle (§8): Handed over → Closed once nothing of it is out of the shelf any more.
        const open = await borrowingRepository.lockForRequest(tx, req.id, OPEN_LOAN_STATUSES);
        if (!open.length && req.status === 'HANDED_OVER')
          await borrowingRepository.updateRequest(tx, req.id, req.version, { status: 'CLOSED' });
        return { requestId: req.id, quantity: sum(returned) };
      },
    );
  },

  /**
   * FR-15 / §10: a return that comes back missing or damaged. Note and photo are required; it appears in Problems.
   * Q-03 (status after a bad return) is undecided, so the status is NOT changed: the item stays Returned and the
   * student stays responsible. One history line (RETURN_PROBLEM_RECORDED, no status change) per allocation.
   */
  recordReturnProblem(
    deps: ServiceDeps,
    ctx: AuthContext,
    requestId: string,
    input: unknown,
    key: string,
  ) {
    return runCommand<ReturnProblemResult>(
      deps,
      ctx,
      {
        name: 'studentRequest.returnProblem',
        idempotencyKey: key,
        input: { requestId, input },
        guard: () => requirePermission(ctx, 'return.accept'),
      },
      async (tx, now) => {
        const { version, reason, note, photoId } = parseInput(ReturnProblemInput, input ?? {});
        const req = await lockRequestOrNotFound(tx, requestId);
        requireLabScope(ctx, req.labId, 'this request');
        checkVersion(req, version);
        const lab = await lockLab(tx, req.labId);
        if (lab.labAssociateId !== ctx.userId)
          throw new ServiceError('FORBIDDEN', `Only the Lab Manager of ${lab.name} can do this.`);
        const returned = (
          await borrowingRepository.lockForRequest(tx, req.id, ['RETURNED'])
        ).filter((a) => a.labId === lab.id);
        if (!returned.length)
          throw new ServiceError(
            'ITEM_CHANGED',
            'Nothing from this request is waiting for a return check.',
            {
              action: 'Refresh the page to see its current status.',
            },
          );
        if ((await borrowingRepository.returnProblemsFor(tx, [req.id])).length)
          throw new ServiceError('ITEM_CHANGED', 'A problem is already recorded for this return.', {
            action: 'Refresh the page. The Central Manager sees it in Problems.',
          });
        await assertPhoto(tx, photoId, 'RETURN', ctx.userId);
        const text = `${reason === 'MISSING' ? 'Missing' : 'Damaged'}: ${note}`;
        const correlationId = newCorrelationId();
        const problemIds: string[] = [];
        for (const a of returned as AllocationRow[]) {
          const [line] = await historyRepository.append(tx, [
            {
              occurredAt: now,
              eventType: 'RETURN_PROBLEM_RECORDED',
              actorId: ctx.userId,
              itemId: a.itemId,
              allocationId: a.id,
              quantity: a.quantity,
              fromStatus: a.status,
              toStatus: a.status,
              fromResponsibleId: a.responsibleUserId,
              toResponsibleId: a.responsibleUserId,
              fromLabId: lab.id,
              toLabId: lab.id,
              note: text,
              photoId,
              shipmentId: null,
              studentRequestId: req.id,
              auditId: null,
              correlationId,
            },
          ]);
          const problem = await problemsRepository.insert(tx, {
            source: 'RETURN_MISSING_OR_DAMAGED',
            labId: lab.id,
            itemId: a.itemId,
            allocationId: a.id,
            quantity: a.quantity,
            reportedById: ctx.userId,
            reportedAt: now,
            note: text,
            photoId,
            historyLineId: line!.id,
          });
          problemIds.push(problem.id);
        }
        return { requestId: req.id, problemIds };
      },
    );
  },

  /* ---------- reads (Lab Manager) ---------- */

  /**
   * Lab Manager lists for their own lab:
   * - `handover`: Approved and Reserved for student ("Ready to hand over"; these are tasks);
   * - `awaiting`: Handed over, waiting for the student to accept (discoverable, not tasks);
   * - `returns`: Returned, waiting for the Lab Manager's check (tasks).
   */
  async list(deps: ServiceDeps, ctx: AuthContext, query: unknown): Promise<BorrowingList> {
    requirePermission(ctx, 'studentRequest.read');
    const { view } = parseInput(BorrowingListQuery, query);
    const labId = lmLabId(ctx);
    const rows = await borrowingRepository.listRequests(deps.db, {
      labId,
      ...(view === 'handover'
        ? { statuses: ['APPROVED'], withAllocationIn: ['RESERVED_FOR_STUDENT'] }
        : view === 'awaiting'
          ? { withAllocationIn: ['HANDED_OVER'] }
          : { withAllocationIn: ['RETURNED'] }),
    });
    const items = await summarize(deps.db, rows);
    return { count: items.length, items };
  },

  /** One request with its four handover photos and history. Out-of-scope requests answer null ("not found"). */
  async detail(
    deps: ServiceDeps,
    ctx: AuthContext,
    requestId: string,
  ): Promise<BorrowingRequestDetail | null> {
    requirePermission(ctx, 'studentRequest.read');
    const [row] = await borrowingRepository.listRequests(deps.db, { id: requestId });
    if (!row || !inLabScope(actorOf(ctx), row.request.labId)) return null;
    const [summary] = await summarize(deps.db, [row]);
    const [returns, photos, history, allocs, times] = await Promise.all([
      deps.db.select().from(returnPhotos).where(eq(returnPhotos.studentRequestId, requestId)),
      borrowingRepository.handoverPhotosFor(deps.db, [requestId]),
      historyViews(deps.db, requestId),
      borrowingRepository.allocationsForRequests(deps.db, [requestId]),
      borrowingRepository.eventTimes(deps.db, [requestId]),
    ]);
    const handoverPhotos: BorrowingRequestDetail['handoverPhotos'] = {};
    for (const p of photos)
      handoverPhotos[p.position] = { photoId: p.photoId, url: photoUrl(p.photoId) };
    const legacyId = photos.length
      ? null
      : (times.find((t) => t.eventType === 'HANDED_OVER')?.photoId ?? null);
    const current = allocs.find((a) => OPEN_LOAN_STATUSES.includes(a.status));
    const holder = current
      ? await borrowingRepository.findUser(deps.db, current.responsibleUserId)
      : null;
    return {
      ...summary!,
      returnPhotos: Object.fromEntries(
        returns.map((p) => [p.position, { photoId: p.photoId, url: photoUrl(p.photoId) }]),
      ),
      handoverPhotos,
      legacyHandoverPhoto: legacyId ? { photoId: legacyId, url: photoUrl(legacyId) } : null,
      history,
      responsible: holder ? { id: holder.id, name: holder.name } : null,
    };
  },
};

/** Plain-language status label used in messages and tests. */
export const statusLabel = (s: InventoryStatus) => INVENTORY_STATUS_LABEL[s];
