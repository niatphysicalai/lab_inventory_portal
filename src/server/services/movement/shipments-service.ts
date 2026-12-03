/**
 * Shipments (FR-08) and the shared receipt service (FR-09, FR-11 acceptance, FR-03 hand-back receipt).
 *
 * Send: With Central Manager → In transit (T-01); the CM stays responsible until the lab accepts.
 * Receive (any receiver, one service): per line, accept some units (→ In lab, or → With Central Manager for a
 * hand-back) and flag the rest (→ Flagged, the sender stays responsible, a Problem is recorded). Partial
 * receipt splits the allocation. Each line can be received once; the first receipt wins.
 */
import type { AuthContext } from '@/contracts/auth/context';
import type { ApiList } from '@/contracts/api/common';
import {
  CreateShipmentRequest,
  ReceiveShipmentRequest,
  ShipmentListQuery,
} from '@/contracts/api/shipments';
import type { Shipment } from '@/contracts/domain/entities';
import type { Actor, TransitionAction } from '@/domain/inventory/transitions';
import { validateReceiptLine } from '@/domain/movement/receipt';
import {
  problemsRepository,
  shipmentsRepository,
  transferRequestsRepository,
  type DbExecutor,
  type ShipmentLineRow,
  type ShipmentRow,
} from '@/server/repositories';
import {
  listShipmentSummaries,
  shipmentLinesWithItems,
  type ShipmentSummaryRecord,
} from '@/server/repositories/read';
import { raiseAlert } from '@/server/alerts/alerts';
import { runCommand } from '@/server/services/shared/command';
import {
  actorOf,
  requireLabScope,
  requirePermission,
  type ServiceDeps,
} from '@/server/services/shared/context';
import { ServiceError, forbidden, notFound } from '@/server/services/shared/errors';
import { iso, isoRequired, parseInput, toList } from '@/server/services/shared/mappers';
import { lockLabs, newCorrelationId, transition } from '@/server/services/shared/transition';
import { finishDeactivationIfClear } from '@/server/services/labs/closure';
import {
  alertCentralManagers,
  assertPhoto,
  lockWaitingRequest,
  moveIntoShipment,
  type Pick,
} from '@/server/services/movement/shared';
import type { LabLifecycle } from '@/contracts/domain/enums';

export const shipmentEntity = (s: ShipmentRow, lines: ShipmentLineRow[]): Shipment => ({
  id: s.id,
  kind: s.kind,
  state: s.state,
  fromLabId: s.fromLabId,
  toLabId: s.toLabId,
  createdById: s.createdById,
  senderId: s.senderId,
  transferRequestId: s.transferRequestId,
  note: s.note,
  createdAt: isoRequired(s.createdAt),
  shippedAt: iso(s.shippedAt),
  completedAt: iso(s.completedAt),
  version: s.version,
  lines: lines.map((l) => ({
    id: l.id,
    shipmentId: l.shipmentId,
    itemId: l.itemId,
    allocationId: l.allocationId,
    quantitySent: l.quantitySent,
    quantityAccepted: l.quantityAccepted,
    quantityFlagged: l.quantityFlagged,
    receivedById: l.receivedById,
    receivedAt: iso(l.receivedAt),
    flagReason: l.flagReason,
    flagNote: l.flagNote,
    flagPhotoId: l.flagPhotoId,
  })),
});

export const shipmentSummaryView = (r: ShipmentSummaryRecord) => ({
  id: r.id,
  kind: r.kind,
  state: r.state,
  fromLab: r.fromLab,
  toLab: r.toLab,
  sender: r.sender,
  lineCount: r.lineCount,
  note: r.note,
  transferRequestId: r.transferRequestId,
  centralRequestId: r.centralRequestId,
  units: r.units,
  unitsReceived: r.unitsReceived,
  unitsAccepted: r.unitsAccepted,
  unitsFlagged: r.unitsFlagged,
  receiver: r.receiver,
  itemsSummary: r.itemsSummary,
  createdAt: isoRequired(r.createdAt),
  shippedAt: iso(r.shippedAt),
  completedAt: iso(r.completedAt),
  version: r.version,
});

/**
 * T-01 inside an open transaction: creates a CENTRAL_TO_LAB shipment and moves the picks to In transit.
 * Also used by stock import with a destination lab (Q-22 decision: two recorded steps, one entry).
 */
export async function shipFromCentral(
  tx: DbExecutor,
  args: {
    actor: Actor;
    toLabId: string;
    picks: readonly Pick[];
    correlationId: string;
    now: Date;
    /** D-029 */
    note?: string | null;
    transferRequestId?: string | null;
  },
) {
  const target = (await lockLabs(tx, [args.toLabId], 'share')).get(args.toLabId);
  if (!target) throw notFound('the receiving lab');
  const { shipment } = await shipmentsRepository.insert(
    tx,
    {
      kind: 'CENTRAL_TO_LAB',
      state: 'IN_TRANSIT',
      fromLabId: null,
      toLabId: target.id,
      createdById: args.actor.userId,
      senderId: args.actor.userId,
      createdAt: args.now,
      shippedAt: args.now,
      transferRequestId: args.transferRequestId ?? null,
      note: args.note?.trim() || null,
    },
    [],
  );
  const lines = await moveIntoShipment(tx, {
    action: 'SHIP_TO_LAB',
    note: args.note,
    actor: args.actor,
    shipment,
    picks: args.picks,
    targetLab: target,
    correlationId: args.correlationId,
    now: args.now,
  });
  await raiseAlert(tx, {
    recipientId: target.labAssociateId,
    type: 'SHIPMENT_SENT',
    subjectType: 'shipment',
    subjectId: shipment.id,
    now: args.now,
  });
  return { shipment, lines };
}

export interface ReceiveResult {
  shipmentId: string;
  accepted: number;
  flagged: number;
  shipmentCompleted: boolean;
  lab: { id: string; name: string; lifecycle: LabLifecycle } | null;
}

const ACCEPT_ACTION: Record<ShipmentRow['kind'], TransitionAction> = {
  CENTRAL_TO_LAB: 'ACCEPT_SHIPMENT',
  LAB_TO_LAB: 'ACCEPT_TRANSFER',
  LAB_HANDBACK: 'ACCEPT_HANDBACK',
  LAB_TO_CENTRAL: 'ACCEPT_FROM_LAB',
};

export const shipmentsService = {
  /* ---------- reads ---------- */

  async list(
    deps: ServiceDeps,
    ctx: AuthContext,
    query: unknown,
  ): Promise<ApiList<ReturnType<typeof shipmentSummaryView>>> {
    requirePermission(ctx, 'shipment.read');
    const q = parseInput(ShipmentListQuery, query ?? {});
    if (q.labId) requireLabScope(ctx, q.labId);
    const actor = actorOf(ctx);
    if (actor.labIds !== 'ALL') {
      // Lab staff see only their own lab's shipments (D-014).
      const own = actor.labIds[0];
      if (!own) return toList([], 0, q);
      q.labId = q.labId ?? own;
    }
    const { rows, total } = await listShipmentSummaries(deps.db, q, q);
    return toList(rows.map(shipmentSummaryView), total, q);
  },

  async get(deps: ServiceDeps, ctx: AuthContext, id: string) {
    requirePermission(ctx, 'shipment.read');
    const { rows } = await listShipmentSummaries(deps.db, { id }, { page: 1, pageSize: 1 });
    const s = rows[0];
    if (!s) return null;
    const actor = actorOf(ctx);
    if (
      actor.labIds !== 'ALL' &&
      !actor.labIds.some((l) => l === s.fromLab?.id || l === s.toLab?.id)
    )
      return null;
    const full = await shipmentsRepository.findById(deps.db, id);
    const lines = await shipmentLinesWithItems(deps.db, id);
    const entity = shipmentEntity(full!.shipment, full!.lines);
    return {
      ...entity,
      fromLab: s.fromLab,
      toLab: s.toLab,
      sender: s.sender,
      lines: lines.map(({ line, itemName, serialOrTag }) => ({
        ...entity.lines.find((l) => l.id === line.id)!,
        itemName,
        serialOrTag,
      })),
    };
  },

  /* ---------- commands ---------- */

  /** FR-08: send stock that is With Central Manager to a lab that can receive (Active, with a Lab Associate). */
  create(deps: ServiceDeps, ctx: AuthContext, input: unknown, key: string) {
    return runCommand<Shipment>(
      deps,
      ctx,
      {
        name: 'shipment.create',
        idempotencyKey: key,
        input,
        guard: () => requirePermission(ctx, 'shipment.create'),
      },
      async (tx, now) => {
        const req = parseInput(CreateShipmentRequest, input);
        // D-029: a Lab Associate's request may be fulfilled from the Central Store.
        const request = req.transferRequestId
          ? await lockWaitingRequest(tx, {
              id: req.transferRequestId,
              expectedVersion: req.transferRequestVersion,
              receivingLabId: req.toLabId,
            })
          : undefined;
        const { shipment, lines } = await shipFromCentral(tx, {
          actor: actorOf(ctx),
          toLabId: req.toLabId,
          picks: req.lines,
          correlationId: newCorrelationId(),
          now,
          note: req.note ?? null,
          transferRequestId: request?.id ?? null,
        });
        if (request)
          await transferRequestsRepository.decide(tx, request.id, request.version, {
            state: 'ACTIONED',
            decidedById: ctx.userId,
            resultingShipmentId: shipment.id,
          });
        return shipmentEntity(shipment, lines);
      },
    );
  },

  /**
   * The shared receipt service. Receivers: the receiving Lab Associate (CM shipments, transfers) or the
   * Central Manager (hand-backs from a Closing lab). Some or all lines may be received in one call.
   */
  receive(deps: ServiceDeps, ctx: AuthContext, shipmentId: string, input: unknown, key: string) {
    return runCommand<ReceiveResult>(
      deps,
      ctx,
      {
        name: 'shipment.receive',
        idempotencyKey: key,
        input: { shipmentId, input },
        guard: () => {
          if (!ctx.permissions.has('shipment.receive') && !ctx.permissions.has('handback.receive'))
            throw forbidden();
        },
      },
      async (tx, now) => {
        const req = parseInput(ReceiveShipmentRequest, input);
        const found = await shipmentsRepository.findById(tx, shipmentId);
        if (!found) throw notFound('this shipment');
        // Items coming to the Central Store (closing hand-back, or a Central Manager request — D-030).
        const isHandback =
          found.shipment.kind === 'LAB_HANDBACK' || found.shipment.kind === 'LAB_TO_CENTRAL';
        // Authorization from the authenticated account only (D-014).
        requirePermission(ctx, isHandback ? 'handback.receive' : 'shipment.receive');
        if (!isHandback) requireLabScope(ctx, found.shipment.toLabId, 'this shipment');

        const shipment = await shipmentsRepository.lockForUpdate(
          tx,
          shipmentId,
          req.expectedVersion,
        );
        if (shipment.state === 'RESERVED')
          throw new ServiceError(
            'TRANSITION_NOT_ALLOWED',
            "These items haven't been shipped yet.",
            {
              action: 'Wait until the supplying lab marks them as shipped.',
            },
          );
        if (shipment.state === 'COMPLETED')
          throw new ServiceError('ITEM_CHANGED', 'This shipment was already received.', {
            action: 'Refresh the page to see what was accepted.',
          });

        const labs = await lockLabs(
          tx,
          [shipment.fromLabId, shipment.toLabId],
          isHandback ? 'update' : 'share',
        );
        const fromLab = shipment.fromLabId ? (labs.get(shipment.fromLabId) ?? null) : null;
        const toLab = shipment.toLabId ? (labs.get(shipment.toLabId) ?? null) : null;
        const actor = actorOf(ctx);
        const correlationId = newCorrelationId();
        const byId = new Map(found.lines.map((l) => [l.id, l]));
        let accepted = 0;
        let flagged = 0;

        const seen = new Set<string>();
        for (const [index, r] of req.lines.entries()) {
          const line = byId.get(r.shipmentLineId);
          const label = `Line ${index + 1}`;
          if (!line)
            throw new ServiceError('VALIDATION_FAILED', `${label} is not part of this shipment.`);
          if (seen.has(line.id))
            throw new ServiceError('VALIDATION_FAILED', `${label} appears twice.`);
          seen.add(line.id);
          if (line.receivedAt)
            throw new ServiceError('ITEM_CHANGED', `${label} was already received.`, {
              action: 'Refresh the page to see what was accepted.',
            });
          validateReceiptLine(r, line.quantitySent, label);
          await assertPhoto(tx, r.flagPhotoId, 'FLAG', ctx.userId);

          const kind = { id: shipment.id, kind: shipment.kind };
          if (r.quantityAccepted > 0) {
            await transition(tx, {
              action: ACCEPT_ACTION[shipment.kind],
              actor,
              allocationId: line.allocationId,
              quantity: r.quantityAccepted,
              sourceLab: fromLab,
              targetLab: toLab,
              shipment: kind,
              correlationId,
              now,
            });
          }
          if (r.quantityFlagged > 0) {
            // After a partial acceptance the original allocation holds exactly the flagged remainder.
            const flag = await transition(tx, {
              action: 'FLAG_ON_RECEIPT',
              actor,
              allocationId: line.allocationId,
              quantity: r.quantityFlagged,
              evidence: { note: r.flagNote, photoId: r.flagPhotoId ?? null },
              sourceLab: fromLab,
              targetLab: toLab,
              shipment: kind,
              correlationId,
              now,
            });
            const problem = await problemsRepository.insert(tx, {
              source: 'FLAGGED_ON_RECEIPT',
              labId: isHandback ? shipment.fromLabId : shipment.toLabId,
              itemId: line.itemId,
              allocationId: flag.moved.id,
              quantity: r.quantityFlagged,
              reportedById: ctx.userId,
              reportedAt: now,
              note: `${r.flagReason === 'MISSING' ? 'Missing' : 'Damaged'}: ${r.flagNote!.trim()}`,
              photoId: r.flagPhotoId ?? null,
              historyLineId: flag.history.id,
            });
            await alertCentralManagers(tx, {
              type: 'FLAGGED_ON_RECEIPT',
              subjectType: 'problem',
              subjectId: problem.id,
              now,
            });
          }
          await shipmentsRepository.recordLineReceipt(tx, line.id, {
            quantityAccepted: r.quantityAccepted,
            quantityFlagged: r.quantityFlagged,
            receivedById: ctx.userId,
            flagReason: r.flagReason ?? null,
            flagNote: r.flagNote ?? null,
            flagPhotoId: r.flagPhotoId ?? null,
          });
          accepted += r.quantityAccepted;
          flagged += r.quantityFlagged;
        }

        const complete = found.lines.every((l) => l.receivedAt || seen.has(l.id));
        await shipmentsRepository.update(tx, shipment.id, shipment.version, {
          state: complete ? 'COMPLETED' : 'IN_TRANSIT',
          completedAt: complete ? now : null,
        });

        let lab: ReceiveResult['lab'] = null;
        if (isHandback && fromLab) {
          // FR-03: the CM's acceptance of the last handed-back item deactivates the lab.
          const result = await finishDeactivationIfClear(tx, fromLab, now);
          lab = { id: result.lab.id, name: result.lab.name, lifecycle: result.lab.lifecycle };
        } else if (toLab) {
          lab = { id: toLab.id, name: toLab.name, lifecycle: toLab.lifecycle };
        }
        return { shipmentId: shipment.id, accepted, flagged, shipmentCompleted: complete, lab };
      },
    );
  },
};
