/** Building blocks shared by shipments, transfers and hand-backs. All run inside the caller's transaction. */
import type { Actor, TransitionAction } from '@/domain/inventory/transitions';
import {
  allocationsRepository,
  photosRepository,
  shipmentsRepository,
  transferRequestsRepository,
  ConflictError,
  type DbExecutor,
  type LabRow,
  type ShipmentLineRow,
  type ShipmentRow,
  type TransferRequestRow,
} from '@/server/repositories';
import { activeCentralManagerIds } from '@/server/repositories/read';
import { photoReferenceCount } from '@/server/repositories/read/photos';
import { ServiceError, notFound } from '@/server/services/shared/errors';
import { transition } from '@/server/services/shared/transition';
import { raiseAlert, type AlertType } from '@/server/alerts/alerts';

export interface Pick {
  allocationId: string;
  expectedVersion: number;
  quantity: number;
}

/** The same allocation may appear only once per command. */
export function assertDistinctPicks(picks: readonly Pick[]) {
  const seen = new Set<string>();
  for (const p of picks) {
    if (seen.has(p.allocationId))
      throw new ServiceError('VALIDATION_FAILED', 'The same stock line was picked twice.', {
        action: 'Pick each stock line once, with the total quantity you want.',
      });
    seen.add(p.allocationId);
  }
}

/**
 * Applies one transition per pick against a shipment and adds its shipment lines.
 * Every pick's allocation is locked first in ascending id order (deadlock-free), then moved.
 */
export async function moveIntoShipment(
  tx: DbExecutor,
  args: {
    action: Extract<
      TransitionAction,
      'SHIP_TO_LAB' | 'START_TRANSFER' | 'SHIP_HANDBACK' | 'PREPARE_FOR_CENTRAL'
    >;
    actor: Actor;
    shipment: ShipmentRow;
    picks: readonly Pick[];
    sourceLab?: LabRow | null;
    targetLab?: LabRow | null;
    correlationId: string;
    now: Date;
    /** D-029: the shipment note, copied onto each history line. */
    note?: string | null;
  },
): Promise<ShipmentLineRow[]> {
  assertDistinctPicks(args.picks);
  await allocationsRepository.lockForUpdate(
    tx,
    args.picks.map((p) => p.allocationId),
  );
  const lines: { itemId: string; allocationId: string; quantitySent: number }[] = [];
  for (const pick of args.picks) {
    const r = await transition(tx, {
      action: args.action,
      actor: args.actor,
      allocationId: pick.allocationId,
      expectedVersion: pick.expectedVersion,
      quantity: pick.quantity,
      sourceLab: args.sourceLab,
      targetLab: args.targetLab,
      shipment: { id: args.shipment.id, kind: args.shipment.kind },
      correlationId: args.correlationId,
      now: args.now,
      ...(args.note?.trim() ? { evidence: { note: args.note.trim() } } : {}),
    });
    lines.push({ itemId: r.moved.itemId, allocationId: r.moved.id, quantitySent: pick.quantity });
  }
  return shipmentsRepository.addLines(tx, args.shipment.id, lines);
}

/**
 * A photo attached as evidence must exist (uploaded first, D-017), be of this step, have been uploaded by the
 * person attaching it, and not already be evidence on another record (security audit S9: no re-use of another
 * person's or another lab's photo).
 */
export async function assertPhoto(
  tx: DbExecutor,
  photoId: string | null | undefined,
  step: 'FLAG' | 'HAND_OVER' | 'RETURN' | 'AUDIT',
  actorId: string,
) {
  if (!photoId) return;
  const photo = await photosRepository.findById(tx, photoId);
  if (!photo || photo.step !== step || photo.uploadedById !== actorId)
    throw new ServiceError('VALIDATION_FAILED', "We couldn't find that photo.", {
      action: 'Take or choose the photo again.',
    });
  if ((await photoReferenceCount(tx, photoId)) > 0)
    throw new ServiceError('VALIDATION_FAILED', 'This photo is already used on another record.', {
      action: 'Take or choose a new photo for this item.',
    });
}

/** §9 alerts for "the Central Manager". */
export async function alertCentralManagers(
  tx: DbExecutor,
  a: {
    type: AlertType;
    subjectType: 'shipment' | 'transferRequest' | 'problem' | 'lab';
    subjectId: string;
    now: Date;
  },
) {
  for (const id of await activeCentralManagerIds(tx))
    await raiseAlert(tx, { recipientId: id, ...a });
}

/**
 * A Lab Associate's request being fulfilled (FR-11 transfer, or Central Store shipment per D-029): it must still be
 * Waiting, unchanged since it was read (when a version is given), and come from the receiving lab. The caller
 * marks it actioned in the same transaction; `decide` re-checks the version, so the first decision wins.
 */
export async function lockWaitingRequest(
  tx: DbExecutor,
  args: { id: string; expectedVersion?: number | undefined; receivingLabId: string },
): Promise<TransferRequestRow> {
  const found = await transferRequestsRepository.findById(tx, args.id);
  if (!found) throw notFound('this request');
  const request = found.request;
  if (request.state !== 'WAITING')
    throw new ServiceError('ITEM_CHANGED', 'This request has already been decided.', {
      action: 'Refresh the page to see the decision.',
    });
  if (args.expectedVersion !== undefined && request.version !== args.expectedVersion)
    throw new ConflictError('This request has changed since it was read.', request.version);
  if (request.labId !== args.receivingLabId)
    throw new ServiceError('VALIDATION_FAILED', 'This request came from another lab.', {
      action: 'Send the items to the lab that asked for them.',
    });
  return request;
}
