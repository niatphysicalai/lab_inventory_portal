/**
 * Transfers (FR-10, FR-11, W5). A Lab Associate asks; the Central Manager declines with a note or goes ahead.
 * Going ahead (or a CM-initiated transfer) reserves In lab stock at the supplying lab (T-07, Reserved for
 * transfer); the supplying Lab Associate marks it shipped (T-13, In transit, they stay responsible); the
 * receiving Lab Associate accepts or flags through the shared receipt service (T-03 / T-05).
 * Stock that is reserved for or held by a student can never be transferred (PRD §4 p.4).
 * No cancel or recall exists (Q-35). One supplying lab per transfer (Q-40 open).
 */
import { z } from 'zod';
import type { AuthContext } from '@/contracts/auth/context';
import type { ApiList } from '@/contracts/api/common';
import {
  CreateTransferRequestRequest,
  DeclineTransferRequestRequest,
  ShipTransferRequest,
  StartTransferRequest,
  TransferRequestListQuery,
} from '@/contracts/api/transfers';
import type { Shipment, TransferRequest } from '@/contracts/domain/entities';
import {
  shipmentsRepository,
  transferRequestsRepository,
  ConflictError,
  type TransferRequestRow,
} from '@/server/repositories';
import { listTransferRequests, type TransferRequestRecord } from '@/server/repositories/read';
import { raiseAlert } from '@/server/alerts/alerts';
import { runCommand } from '@/server/services/shared/command';
import {
  actorOf,
  requireLabScope,
  requirePermission,
  type ServiceDeps,
} from '@/server/services/shared/context';
import { ServiceError, notFound } from '@/server/services/shared/errors';
import { iso, isoRequired, parseInput, toList } from '@/server/services/shared/mappers';
import { lockLabs, newCorrelationId, transition } from '@/server/services/shared/transition';
import { alertCentralManagers, moveIntoShipment } from '@/server/services/movement/shared';
import { shipmentEntity } from '@/server/services/movement/shipments-service';

const requestView = (r: TransferRequestRecord) => ({
  id: r.id,
  labId: r.labId,
  requestedById: r.requestedById,
  lines: r.lines,
  reason: r.reason,
  state: r.state,
  decisionNote: r.decisionNote,
  decidedById: r.decidedById,
  decidedAt: iso(r.decidedAt),
  resultingShipmentId: r.resultingShipmentId,
  createdAt: isoRequired(r.createdAt),
  version: r.version,
  lab: r.lab,
  requestedBy: r.requestedBy,
  decidedBy: r.decidedBy,
});

const requestEntity = (
  r: TransferRequestRow,
  lines: TransferRequest['lines'],
): TransferRequest => ({
  id: r.id,
  labId: r.labId,
  requestedById: r.requestedById,
  lines,
  reason: r.reason,
  state: r.state,
  decisionNote: r.decisionNote,
  decidedById: r.decidedById,
  decidedAt: iso(r.decidedAt),
  resultingShipmentId: r.resultingShipmentId,
  createdAt: isoRequired(r.createdAt),
  version: r.version,
});

/** StartTransferRequest plus the request's version when going ahead with a Lab Associate's request. */
export const StartTransferCommand = z.intersection(
  StartTransferRequest,
  z.object({ transferRequestVersion: z.number().int().min(1).optional() }),
);

export const transfersService = {
  /* ---------- reads ---------- */

  async listRequests(
    deps: ServiceDeps,
    ctx: AuthContext,
    query: unknown,
  ): Promise<ApiList<ReturnType<typeof requestView>>> {
    requirePermission(ctx, 'transferRequest.read');
    const q = parseInput(TransferRequestListQuery, query ?? {});
    const actor = actorOf(ctx);
    if (actor.labIds !== 'ALL') {
      // A Lab Associate sees only their own lab's requests.
      const own = actor.labIds[0];
      if (!own || (q.labId && q.labId !== own)) return toList([], 0, q);
      q.labId = own;
    }
    const { rows, total } = await listTransferRequests(deps.db, q, q);
    return toList(rows.map(requestView), total, q);
  },

  async getRequest(deps: ServiceDeps, ctx: AuthContext, id: string) {
    requirePermission(ctx, 'transferRequest.read');
    const { rows } = await listTransferRequests(deps.db, { id }, { page: 1, pageSize: 1 });
    const r = rows[0];
    if (!r) return null;
    const actor = actorOf(ctx);
    if (actor.labIds !== 'ALL' && !actor.labIds.includes(r.labId)) return null;
    return requestView(r);
  },

  /* ---------- commands ---------- */

  /** Shared operation (Lab Associate, FR-10): ask for items; moves nothing. Alerts the Central Manager. */
  createRequest(deps: ServiceDeps, ctx: AuthContext, input: unknown, key: string) {
    return runCommand<TransferRequest>(
      deps,
      ctx,
      {
        name: 'transferRequest.create',
        idempotencyKey: key,
        input,
        guard: () => requirePermission(ctx, 'transferRequest.create'),
      },
      async (tx, now) => {
        const req = parseInput(CreateTransferRequestRequest, input);
        const actor = actorOf(ctx);
        const labId = actor.labIds === 'ALL' ? undefined : actor.labIds[0];
        if (!labId) throw new ServiceError('FORBIDDEN', 'You are not assigned to a lab.');
        const lab = (await lockLabs(tx, [labId], 'share')).get(labId);
        if (!lab || lab.labAssociateId !== ctx.userId) throw notFound('your lab');
        if (lab.lifecycle !== 'ACTIVE')
          throw new ServiceError(
            'LAB_NOT_ACTIVE',
            `${lab.name} is not active, so it can't ask for items.`,
          );
        const created = await transferRequestsRepository.insert(
          tx,
          { labId, requestedById: ctx.userId, reason: req.reason },
          req.lines,
        );
        await alertCentralManagers(tx, {
          type: 'TRANSFER_REQUESTED',
          subjectType: 'transferRequest',
          subjectId: created.id,
          now,
        });
        return requestEntity(
          created,
          req.lines.map((l) => ({
            description: l.description,
            itemId: l.itemId ?? null,
            quantity: l.quantity,
          })),
        );
      },
    );
  },

  /** FR-11: decline with a note (required). First decision wins. */
  decline(deps: ServiceDeps, ctx: AuthContext, id: string, input: unknown, key: string) {
    return runCommand<TransferRequest>(
      deps,
      ctx,
      {
        name: 'transferRequest.decline',
        idempotencyKey: key,
        input: { id, input },
        guard: () => requirePermission(ctx, 'transferRequest.decide'),
      },
      async (tx) => {
        const raw = (input ?? {}) as { note?: unknown };
        if (typeof raw.note !== 'string' || !raw.note.trim())
          throw new ServiceError(
            'NOTE_REQUIRED',
            'Write a note saying why the request is declined.',
            {
              action: 'The Lab Associate will see this note.',
            },
          );
        const req = parseInput(DeclineTransferRequestRequest, input);
        const found = await transferRequestsRepository.findById(tx, id);
        if (!found) throw notFound('this request');
        const decided = await transferRequestsRepository.decide(tx, id, req.expectedVersion, {
          state: 'DECLINED',
          decidedById: ctx.userId,
          decisionNote: req.note,
        });
        return requestEntity(decided, found.lines);
      },
    );
  },

  /**
   * T-07: the CM starts a transfer (going ahead with a request, or on their own). Picks must be In lab at the
   * supplying lab; the receiving lab must be Active with a Lab Associate. Alerts the supplying Lab Associate.
   */
  start(deps: ServiceDeps, ctx: AuthContext, input: unknown, key: string) {
    return runCommand<Shipment>(
      deps,
      ctx,
      {
        name: 'transfer.start',
        idempotencyKey: key,
        input,
        guard: () => requirePermission(ctx, 'transfer.start'),
      },
      async (tx, now) => {
        const req = parseInput(StartTransferCommand, input);
        const labs = await lockLabs(tx, [req.fromLabId, req.toLabId], 'share');
        const from = labs.get(req.fromLabId);
        const to = labs.get(req.toLabId);
        if (!from) throw notFound('the supplying lab');
        if (!to) throw notFound('the receiving lab');
        if (!from.labAssociateId)
          throw new ServiceError(
            'TRANSITION_NOT_ALLOWED',
            `${from.name} has no Lab Associate to ship the items.`,
            {
              action: 'Assign a Lab Associate to the supplying lab first.',
            },
          );

        let request: TransferRequestRow | undefined;
        if (req.transferRequestId) {
          const found = await transferRequestsRepository.findById(tx, req.transferRequestId);
          if (!found) throw notFound('this request');
          request = found.request;
          if (request.state !== 'WAITING')
            throw new ServiceError('ITEM_CHANGED', 'This request has already been decided.', {
              action: 'Refresh the page to see the decision.',
            });
          if (
            req.transferRequestVersion !== undefined &&
            request.version !== req.transferRequestVersion
          )
            throw new ConflictError('This request has changed since it was read.', request.version);
          if (request.labId !== to.id)
            throw new ServiceError('VALIDATION_FAILED', 'This request came from another lab.', {
              action: 'Send the items to the lab that asked for them.',
            });
        }

        const { shipment } = await shipmentsRepository.insert(
          tx,
          {
            kind: 'LAB_TO_LAB',
            state: 'RESERVED',
            fromLabId: from.id,
            toLabId: to.id,
            createdById: ctx.userId,
            senderId: from.labAssociateId,
            transferRequestId: request?.id ?? null,
            createdAt: now,
          },
          [],
        );
        const lines = await moveIntoShipment(tx, {
          action: 'START_TRANSFER',
          actor: actorOf(ctx),
          shipment,
          picks: req.lines,
          sourceLab: from,
          targetLab: to,
          correlationId: newCorrelationId(),
          now,
        });
        if (request)
          await transferRequestsRepository.decide(tx, request.id, request.version, {
            state: 'ACTIONED',
            decidedById: ctx.userId,
            resultingShipmentId: shipment.id,
          });
        await raiseAlert(tx, {
          recipientId: from.labAssociateId,
          type: 'TRANSFER_STARTED',
          subjectType: 'shipment',
          subjectId: shipment.id,
          now,
        });
        return shipmentEntity(shipment, lines);
      },
    );
  },

  /**
   * Shared operation (supplying Lab Associate, T-13): mark the reserved transfer shipped. Every line moves to
   * In transit; the supplying Lab Associate stays responsible until the receiving lab accepts.
   */
  ship(deps: ServiceDeps, ctx: AuthContext, shipmentId: string, input: unknown, key: string) {
    return runCommand<Shipment>(
      deps,
      ctx,
      {
        name: 'transfer.ship',
        idempotencyKey: key,
        input: { shipmentId, input },
        guard: () => requirePermission(ctx, 'transfer.ship'),
      },
      async (tx, now) => {
        const { expectedVersion } = parseInput(ShipTransferRequest, input);
        const found = await shipmentsRepository.findById(tx, shipmentId);
        if (!found || found.shipment.kind !== 'LAB_TO_LAB') throw notFound('this transfer');
        requireLabScope(ctx, found.shipment.fromLabId, 'this transfer');
        const shipment = await shipmentsRepository.lockForUpdate(tx, shipmentId, expectedVersion);
        if (shipment.state !== 'RESERVED')
          throw new ServiceError('ITEM_CHANGED', 'This transfer was already shipped.', {
            action: 'Refresh the page to see where it is.',
          });
        const labs = await lockLabs(tx, [shipment.fromLabId, shipment.toLabId], 'share');
        const from = labs.get(shipment.fromLabId!);
        const correlationId = newCorrelationId();
        for (const line of found.lines) {
          await transition(tx, {
            action: 'SHIP_TRANSFER',
            actor: actorOf(ctx),
            allocationId: line.allocationId,
            sourceLab: from,
            shipment: { id: shipment.id, kind: shipment.kind },
            correlationId,
            now,
          });
        }
        const updated = await shipmentsRepository.update(tx, shipment.id, shipment.version, {
          state: 'IN_TRANSIT',
          shippedAt: now,
        });
        await raiseAlert(tx, {
          recipientId: labs.get(shipment.toLabId!)?.labAssociateId,
          type: 'TRANSFER_SHIPPED',
          subjectType: 'shipment',
          subjectId: shipment.id,
          now,
        });
        return shipmentEntity(updated, found.lines);
      },
    );
  },
};
