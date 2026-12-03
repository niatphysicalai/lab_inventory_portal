/**
 * Runs ONE state-machine transition inside the caller's transaction:
 *   lock the allocation → compare its version → applyTransition (pure rules) → move or split the quantity →
 *   write exactly one permanent history line.
 * Nothing here commits; the surrounding command transaction does, or rolls everything back.
 */
import { randomUUID } from 'node:crypto';
import type { ShipmentKind } from '@/contracts/domain/enums';
import {
  applyTransition,
  type Actor,
  type LabSnapshot,
  type TransitionAction,
  type TransitionOutcome,
} from '@/domain/inventory/transitions';
import {
  allocationsRepository,
  historyRepository,
  labsRepository,
  ConflictError,
  type AllocationRow,
  type DbExecutor,
  type HistoryRow,
  type LabRow,
} from '@/server/repositories';
import { notFound } from '@/server/services/shared/errors';

export const newCorrelationId = () => randomUUID();

export const labSnapshot = (lab: LabRow): LabSnapshot => ({
  id: lab.id,
  name: lab.name,
  lifecycle: lab.lifecycle,
  labAssociateId: lab.labAssociateId,
  instructorId: lab.instructorId,
});

/** Locks the labs a command depends on (ascending id order) and returns them by id. */
export async function lockLabs(
  tx: DbExecutor,
  ids: (string | null | undefined)[],
  mode: 'share' | 'update' = 'share',
): Promise<Map<string, LabRow>> {
  const rows = await labsRepository.lock(
    tx,
    ids.filter((x): x is string => !!x),
    mode,
  );
  return new Map(rows.map((r) => [r.id, r]));
}

export interface TransitionStep {
  action: TransitionAction;
  actor: Actor;
  allocationId: string;
  /** The version the person saw. Omitted only when the allocation was locked by this command already. */
  expectedVersion?: number;
  /** Defaults to the whole allocation. */
  quantity?: number;
  evidence?: { photoId?: string | null; note?: string | null };
  sourceLab?: LabRow | null;
  targetLab?: LabRow | null;
  shipment?: { id: string; kind: ShipmentKind } | null;
  studentRequest?: { id: string; studentId: string; labId: string } | null;
  correlationId: string;
  now: Date;
  auditId?: string | null;
}

export interface TransitionResult {
  before: AllocationRow;
  moved: AllocationRow;
  remainder: AllocationRow | null;
  history: HistoryRow;
  outcome: TransitionOutcome;
}

export async function transition(tx: DbExecutor, step: TransitionStep): Promise<TransitionResult> {
  const [row] = await allocationsRepository.lockForUpdate(tx, [step.allocationId]);
  if (!row) throw notFound('this item');
  if (step.expectedVersion !== undefined && row.version !== step.expectedVersion)
    throw new ConflictError('This item has changed since it was read.', row.version);

  const outcome = applyTransition({
    action: step.action,
    actor: step.actor,
    allocation: row,
    quantity: step.quantity ?? row.quantity,
    evidence: step.evidence,
    sourceLab: step.sourceLab ? labSnapshot(step.sourceLab) : null,
    targetLab: step.targetLab ? labSnapshot(step.targetLab) : null,
    shipment: step.shipment ?? null,
    studentRequest: step.studentRequest ?? null,
  });

  const { moved, remainder } = await allocationsRepository.moveQuantity(tx, {
    allocationId: row.id,
    expectedVersion: row.version,
    quantity: outcome.history.quantity,
    to: outcome.placement,
  });

  const h = outcome.history;
  const [history] = await historyRepository.append(tx, [
    {
      occurredAt: step.now,
      eventType: h.eventType,
      actorId: step.actor.userId,
      itemId: row.itemId,
      allocationId: moved.id,
      quantity: h.quantity,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      fromResponsibleId: h.fromResponsibleId,
      toResponsibleId: h.toResponsibleId,
      fromLabId: h.fromLabId,
      toLabId: h.toLabId,
      note: h.note,
      photoId: h.photoId,
      shipmentId: h.shipmentId,
      studentRequestId: h.studentRequestId,
      auditId: step.auditId ?? null,
      correlationId: step.correlationId,
    },
  ]);
  return { before: row, moved, remainder, history: history!, outcome };
}
