/**
 * Running an audit as a Lab Manager (FR-16, W6). Role and lab come only from the authenticated context.
 *
 * - Start: pick a date (today or earlier, IST). The audit lists every allocation In lab and With student at
 *   the lab at that moment (D-010 allocations; quantity split lines stay separate).
 * - Mark: Present or Missing per line, saved as a draft any time (lines stay editable until submit).
 * - Submit: every line marked; Present above the photo limit needs a photo (both groups). The audit and its
 *   lines are then frozen by the database. Each line writes one AUDIT_RESULT history line (no status change:
 *   Q-03 is undefined, so a Missing item keeps its status). Missing lines also create a Problem (CM Problems).
 */
import type { AuthContext } from '@/contracts/auth/context';
import { AUDIT_PHOTO_THRESHOLD_PAISE } from '@/contracts/domain/enums';
import type { AuditGroup, AuditMark } from '@/contracts/domain/enums';
import {
  SaveAuditMarksRequest,
  StartAuditRequest,
  SubmitAuditRequest,
  type AuditMarkInput,
  type LmAuditDetail,
  type LmAuditLineView,
  type LmAuditListItem,
} from '@/data-access/views-lm-audits';
import { istDay } from '@/domain/time';
import { auditsRepository, historyRepository, labsRepository } from '@/server/repositories';
import { problemsRepository } from '@/server/repositories';
import { photosRepository } from '@/server/repositories';
import {
  allocationsByIds,
  auditLinesWithCost,
  auditableAllocations,
  findAudit,
  listAuditsForLab,
  lockAudit,
  setLineMark,
  type AuditLineRecord,
} from '@/server/repositories/audit/run-records';
import { photoReferenceCount } from '@/server/repositories/read/photos';
import type { DbExecutor } from '@/server/repositories/types';
import { runCommand } from '@/server/services/shared/command';
import { actorOf, requirePermission, type ServiceDeps } from '@/server/services/shared/context';
import { ServiceError, forbidden, notFound } from '@/server/services/shared/errors';
import { isoRequired, parseInput } from '@/server/services/shared/mappers';
import { newCorrelationId } from '@/server/services/shared/transition';

/** Photos for an audit line come from the shared photo step: AUDIT, or FLAG from the shared photo input. */
const AUDIT_PHOTO_STEPS = new Set(['AUDIT', 'FLAG']);

/** The one lab the signed-in Lab Manager works for (never taken from the request). */
export function ownLabId(ctx: AuthContext): string {
  const actor = actorOf(ctx);
  const labId = actor.labIds === 'ALL' ? undefined : actor.labIds[0];
  if (!labId) throw forbidden();
  return labId;
}

async function ownLab(db: DbExecutor, ctx: AuthContext) {
  const lab = await labsRepository.findById(db, ownLabId(ctx));
  if (!lab) throw notFound('your lab');
  return lab;
}

const requiresPhoto = (l: Pick<AuditLineRecord, 'unitCostPaise'>) =>
  l.unitCostPaise > AUDIT_PHOTO_THRESHOLD_PAISE;

function lineView(l: AuditLineRecord): LmAuditLineView {
  return {
    id: l.id,
    itemId: l.itemId,
    itemName: l.itemName,
    quantity: l.quantity,
    group: l.group,
    student: l.studentId && l.studentName ? { id: l.studentId, name: l.studentName } : null,
    mark: l.mark,
    photoId: l.photoId,
    photoRequiredForPresent: requiresPhoto(l),
  };
}

/** A photo attached to an audit line: uploaded by this person, for this kind of step, used once. */
async function assertLinePhoto(
  tx: DbExecutor,
  photoId: string,
  actorId: string,
  currentPhotoId: string | null,
) {
  if (photoId === currentPhotoId) return;
  const photo = await photosRepository.findById(tx, photoId);
  if (!photo || !AUDIT_PHOTO_STEPS.has(photo.step) || photo.uploadedById !== actorId)
    throw new ServiceError('VALIDATION_FAILED', "We couldn't find that photo.", {
      action: 'Take or choose the photo again.',
    });
  if ((await photoReferenceCount(tx, photoId)) > 0)
    throw new ServiceError('VALIDATION_FAILED', 'This photo is already used on another record.', {
      action: 'Take or choose a new photo for this item.',
    });
}

/** Saves marks on an unsubmitted audit's lines. Returns nothing; the caller re-reads lines. */
async function applyMarks(
  tx: DbExecutor,
  auditId: string,
  marks: AuditMarkInput[],
  actorId: string,
) {
  const lines = await auditLinesWithCost(tx, auditId);
  const byId = new Map(lines.map((l) => [l.id, l]));
  const seen = new Set<string>();
  const usedPhotos = new Set<string>();
  for (const m of marks) {
    const line = byId.get(m.lineId);
    if (!line)
      throw new ServiceError('VALIDATION_FAILED', 'One of the items is not part of this audit.', {
        action: 'Reload the audit and try again.',
      });
    if (seen.has(m.lineId))
      throw new ServiceError('VALIDATION_FAILED', 'An item was marked twice.', {
        action: 'Mark each item once.',
      });
    seen.add(m.lineId);
    // `photoId` omitted keeps the current photo; null removes it. A cleared mark also clears the photo.
    const photoId = m.mark === null ? null : m.photoId === undefined ? line.photoId : m.photoId;
    if (photoId) {
      if (usedPhotos.has(photoId))
        throw new ServiceError('VALIDATION_FAILED', 'The same photo was used for two items.', {
          action: 'Take or choose a separate photo for each item.',
        });
      usedPhotos.add(photoId);
      await assertLinePhoto(tx, photoId, actorId, line.photoId);
    }
    await setLineMark(tx, line.id, m.mark, photoId);
  }
}

export const auditRunService = {
  /** This lab's audits: drafts first, then submitted audits, newest first. */
  async list(deps: ServiceDeps, ctx: AuthContext): Promise<LmAuditListItem[]> {
    requirePermission(ctx, 'audit.read');
    const rows = await listAuditsForLab(deps.db, ownLabId(ctx));
    return rows.map((r) => ({
      id: r.id,
      auditDate: r.auditDate,
      state: r.submittedAt ? 'SUBMITTED' : 'IN_PROGRESS',
      submittedAt: r.submittedAt ? isoRequired(r.submittedAt) : null,
      submittedByName: r.submittedByName,
      lineCount: r.lineCount,
      markedCount: r.markedCount,
      missingCount: r.missingCount,
    }));
  },

  /** One audit of this lab with its lines. Another lab's audit answers "not found" (null). */
  async get(deps: ServiceDeps, ctx: AuthContext, id: string): Promise<LmAuditDetail | null> {
    requirePermission(ctx, 'audit.read');
    const labId = ownLabId(ctx);
    const audit = await findAudit(deps.db, id);
    if (!audit || audit.labId !== labId) return null;
    const lab = await ownLab(deps.db, ctx);
    const lines = await auditLinesWithCost(deps.db, id);
    const detail = (await listAuditsForLab(deps.db, labId)).find((a) => a.id === id);
    return {
      id: audit.id,
      lab: { id: lab.id, name: lab.name },
      auditDate: audit.auditDate,
      version: audit.version,
      state: audit.submittedAt ? 'SUBMITTED' : 'IN_PROGRESS',
      submittedAt: audit.submittedAt ? isoRequired(audit.submittedAt) : null,
      submittedByName: detail?.submittedByName ?? null,
      lines: lines.map(lineView),
    };
  },

  /** Starts an audit for a chosen date (today or earlier). Lists everything In lab and With student now. */
  start(deps: ServiceDeps, ctx: AuthContext, input: unknown, key: string) {
    return runCommand<{ id: string }>(
      deps,
      ctx,
      {
        name: 'lmAudit.start',
        idempotencyKey: key,
        input,
        guard: () => requirePermission(ctx, 'audit.run'),
      },
      async (tx, now) => {
        const req = parseInput(StartAuditRequest, input);
        const lab = await ownLab(tx, ctx);
        if (lab.lifecycle === 'DEACTIVATED')
          throw new ServiceError('LAB_NOT_ACTIVE', `${lab.name} is deactivated.`);
        if (req.auditDate > istDay(now))
          throw new ServiceError(
            'VALIDATION_FAILED',
            "An audit can't be started for a future date.",
            {
              fieldErrors: [{ path: 'auditDate', message: 'Choose today or an earlier date.' }],
              action: 'Choose today or an earlier date.',
            },
          );
        const allocs = await auditableAllocations(tx, lab.id);
        const audit = await auditsRepository.start(
          tx,
          { labId: lab.id, auditDate: req.auditDate, startedById: ctx.userId },
          allocs.map((a) => ({
            allocationId: a.id,
            itemId: a.itemId,
            quantity: a.quantity,
            group: (a.status === 'WITH_STUDENT' ? 'WITH_STUDENT' : 'IN_LAB') as AuditGroup,
            studentId: a.status === 'WITH_STUDENT' ? a.studentId : null,
          })),
        );
        return { id: audit.id };
      },
    );
  },

  /** Saves marks and photos as a draft. Nothing is final until the audit is submitted. */
  saveMarks(deps: ServiceDeps, ctx: AuthContext, auditId: string, input: unknown, key: string) {
    return runCommand<{ saved: number }>(
      deps,
      ctx,
      {
        name: `lmAudit.saveMarks:${auditId}`,
        idempotencyKey: key,
        input,
        guard: () => requirePermission(ctx, 'audit.run'),
      },
      async (tx) => {
        const req = parseInput(SaveAuditMarksRequest, input);
        const audit = await lockAudit(tx, auditId);
        if (!audit || audit.labId !== ownLabId(ctx)) throw notFound('this audit');
        if (audit.submittedAt)
          throw new ServiceError('ITEM_CHANGED', 'This audit was already submitted and is final.', {
            action: 'Start a new audit if you need to check again.',
          });
        await applyMarks(tx, auditId, req.marks, ctx.userId);
        return { saved: req.marks.length };
      },
    );
  },

  /**
   * Submits the audit. Refuses while any item is unmarked, or Present without a photo above the limit.
   * First action wins: a second submit (or one for an audit that changed) is told it already changed.
   */
  submit(deps: ServiceDeps, ctx: AuthContext, auditId: string, input: unknown, key: string) {
    return runCommand<{ id: string; missingCount: number; lineCount: number }>(
      deps,
      ctx,
      {
        name: `lmAudit.submit:${auditId}`,
        idempotencyKey: key,
        input,
        guard: () => requirePermission(ctx, 'audit.run'),
      },
      async (tx, now) => {
        const req = parseInput(SubmitAuditRequest, input);
        const locked = await lockAudit(tx, auditId);
        if (!locked || locked.labId !== ownLabId(ctx)) throw notFound('this audit');
        if (locked.submittedAt || locked.version !== req.expectedVersion)
          throw new ServiceError('ITEM_CHANGED', 'This audit was already submitted.', {
            action: 'Refresh the page to see the saved audit.',
          });
        if (req.marks?.length) await applyMarks(tx, auditId, req.marks, ctx.userId);

        const lines = await auditLinesWithCost(tx, auditId);
        const unmarked = lines.filter((l) => !l.mark);
        if (unmarked.length)
          throw new ServiceError(
            'VALIDATION_FAILED',
            `${unmarked.length} item${unmarked.length === 1 ? ' is' : 's are'} not marked yet.`,
            {
              action: 'Mark every item Present or Missing, then submit.',
            },
          );
        const noPhoto = lines.filter((l) => l.mark === 'PRESENT' && requiresPhoto(l) && !l.photoId);
        if (noPhoto.length)
          throw new ServiceError(
            'PHOTO_REQUIRED',
            `A photo is needed to mark ${noPhoto[0]!.itemName} as Present${noPhoto.length > 1 ? ` (and ${noPhoto.length - 1} more)` : ''}.`,
            {
              action: 'Add a photo for each item that costs more than ₹5,000, or mark it Missing.',
            },
          );

        // The stock must still be what the audit listed (first action wins if something moved meanwhile).
        const allocs = new Map(
          (
            await allocationsByIds(
              tx,
              lines.map((l) => l.allocationId),
            )
          ).map((a) => [a.id, a]),
        );
        const moved = lines.filter((l) => {
          const a = allocs.get(l.allocationId);
          const stillSame =
            !!a &&
            a.labId === locked.labId &&
            a.quantity === l.quantity &&
            a.status === (l.group === 'WITH_STUDENT' ? 'WITH_STUDENT' : 'IN_LAB');
          return !stillSame;
        });
        if (moved.length)
          throw new ServiceError(
            'ITEM_CHANGED',
            `${moved[0]!.itemName} has changed since this audit was started.`,
            {
              action: 'Start a new audit so it lists the items as they are now.',
            },
          );

        const correlationId = newCorrelationId();
        const missing: AuditMark = 'MISSING';
        let missingCount = 0;
        for (const l of lines) {
          const a = allocs.get(l.allocationId)!;
          const [history] = await historyRepository.append(tx, [
            {
              occurredAt: now,
              eventType: 'AUDIT_RESULT',
              actorId: ctx.userId,
              itemId: l.itemId,
              allocationId: l.allocationId,
              quantity: l.quantity,
              fromStatus: a.status,
              toStatus: a.status,
              fromResponsibleId: a.responsibleUserId,
              toResponsibleId: a.responsibleUserId,
              fromLabId: a.labId,
              toLabId: a.labId,
              note: `Audit ${locked.auditDate}: ${l.mark === 'PRESENT' ? 'Present' : 'Missing'}`,
              photoId: l.photoId,
              auditId,
              correlationId,
            },
          ]);
          if (l.mark === missing) {
            missingCount += 1;
            await problemsRepository.insert(tx, {
              source: 'AUDIT_MISSING',
              labId: locked.labId,
              itemId: l.itemId,
              allocationId: l.allocationId,
              quantity: l.quantity,
              reportedById: ctx.userId,
              reportedAt: now,
              note: `Marked Missing in the audit of ${locked.auditDate}`,
              photoId: l.photoId,
              historyLineId: history!.id,
            });
          }
        }
        await auditsRepository.submit(tx, auditId, locked.version, ctx.userId);
        return { id: auditId, missingCount, lineCount: lines.length };
      },
    );
  },
};
