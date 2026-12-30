/**
 * Central Manager requests to a campus (D-030 §3). Shared domain operations for two roles:
 *
 * - Central Manager: `create` asks one Active campus (with a Lab Manager) for items and quantities, with a reason
 *   and optional instructions. Asking moves nothing.
 * - Campus Lab Manager: `prepare` picks In lab stock at their own lab (never student-held, reserved or moving
 *   stock) — In lab → Reserved for transfer (T-14), the Lab Manager stays responsible — into ONE new
 *   LAB_TO_CENTRAL shipment, and marks the request ACTIONED in the same transaction. Fewer units than asked need a
 *   shortfall note (the request closes as "Partly sent"). Then `ship` marks that shipment shipped:
 *   Reserved for transfer → In transit (T-15), still the Lab Manager's responsibility.
 * - The Central Manager receives through the shared receipt service (`shipmentsService.receive`, T-16 / T-05).
 *
 * Authorization comes only from the authenticated account; a Lab Manager of another campus gets "not found".
 * Every status change goes through `transition()` (one history line each); the request and shipment are
 * version-checked so a second prepare or ship of the same thing fails (first action wins).
 */
import { z } from 'zod';
import { requireUserPhone } from '@/server/auth/recovery';
import type { AuthContext } from '@/contracts/auth/context';
import type { ApiList } from '@/contracts/api/common';
import { ExpectedVersion, ListQuery, Uuid } from '@/contracts/api/common';
import { AllocationPick } from '@/contracts/api/shipments';
import { CENTRAL_REQUEST_STATES, INVENTORY_STATUS_LABEL } from '@/contracts/domain/enums';
import type { Shipment } from '@/contracts/domain/entities';
import {
  allocationsRepository,
  itemsRepository,
  shipmentsRepository,
  ConflictError,
} from '@/server/repositories';
import { centralRequestsRepository } from '@/server/repositories/movement/central-requests';
import {
  inLabAllocationsAtLab,
  listCentralRequests,
  type CentralRequestRecord,
} from '@/server/repositories/read';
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
import { assertDistinctPicks, moveIntoShipment } from '@/server/services/movement/shared';
import { shipmentEntity } from '@/server/services/movement/shipments-service';

/* ---------------- request schemas (owned here; not in src/contracts) ---------------- */

const Text500 = z.string().trim().max(500);

export const CreateCentralRequestInput = z.object({
  labId: Uuid,
  lines: z
    .array(z.object({ itemId: Uuid, quantity: z.number().int().min(1).max(100_000) }))
    .min(1)
    .max(100),
  reason: Text500.min(1, 'Write why you need these items.'),
  instructions: Text500.optional(),
});
export type CreateCentralRequestInput = z.infer<typeof CreateCentralRequestInput>;

export const PrepareCentralRequestInput = z.object({
  /** The request's version as the Lab Manager saw it. */
  expectedVersion: ExpectedVersion,
  picks: z.array(AllocationPick).min(1).max(500),
  shortfallNote: Text500.optional(),
});
export type PrepareCentralRequestInput = z.infer<typeof PrepareCentralRequestInput>;

export const ShipToCentralInput = z.object({ expectedVersion: ExpectedVersion });
export type ShipToCentralInput = z.infer<typeof ShipToCentralInput>;

export const CentralRequestListQuery = ListQuery.extend({
  state: z.enum(CENTRAL_REQUEST_STATES).optional(),
  labId: Uuid.optional(),
});

/* ---------------- views ---------------- */

export const centralRequestView = (r: CentralRequestRecord) => ({
  id: r.id,
  lab: r.lab,
  labManager: r.labManager,
  requestedBy: r.requestedBy,
  actionedBy: r.actionedBy,
  reason: r.reason,
  instructions: r.instructions,
  state: r.state,
  shortfallNote: r.shortfallNote,
  actionedAt: iso(r.actionedAt),
  resultingShipmentId: r.resultingShipmentId,
  createdAt: isoRequired(r.createdAt),
  version: r.version,
  lines: r.lines,
  requestedUnits: r.lines.reduce((n, l) => n + l.quantity, 0),
});
export type CentralRequestServiceView = ReturnType<typeof centralRequestView>;

export interface CentralRequestCreated {
  id: string;
  labId: string;
  state: 'WAITING';
  version: number;
}

export interface CentralRequestPrepared {
  requestId: string;
  requestVersion: number;
  shortfall: boolean;
  shipment: Shipment;
}

const NON_PICKABLE_MESSAGE = (status: keyof typeof INVENTORY_STATUS_LABEL) =>
  `This item is ${INVENTORY_STATUS_LABEL[status]}, so it can't be sent to the Central Store.`;

export const centralRequestsService = {
  /* ---------- reads ---------- */

  /** CM: every campus. Lab Manager: only their own campus (D-014). Newest first. */
  async list(
    deps: ServiceDeps,
    ctx: AuthContext,
    query: unknown,
  ): Promise<ApiList<CentralRequestServiceView>> {
    requirePermission(ctx, 'centralRequest.read');
    const q = parseInput(CentralRequestListQuery, query ?? {});
    const actor = actorOf(ctx);
    if (actor.labIds !== 'ALL') {
      const own = actor.labIds[0];
      if (!own || (q.labId && q.labId !== own)) return toList([], 0, q);
      q.labId = own;
    }
    const { rows, total } = await listCentralRequests(deps.db, q, q);
    return toList(rows.map(centralRequestView), total, q);
  },

  async get(
    deps: ServiceDeps,
    ctx: AuthContext,
    id: string,
  ): Promise<CentralRequestServiceView | null> {
    requirePermission(ctx, 'centralRequest.read');
    if (!Uuid.safeParse(id).success) return null;
    const { rows } = await listCentralRequests(deps.db, { id }, { page: 1, pageSize: 1 });
    const r = rows[0];
    if (!r) return null;
    const actor = actorOf(ctx);
    if (actor.labIds !== 'ALL' && !actor.labIds.includes(r.lab.id)) return null;
    return centralRequestView(r);
  },

  /**
   * In lab stock at a campus, one row per allocation (read-only; reserves nothing). The CM sees any campus while
   * choosing what to ask for; a Lab Manager only their own (for the Prepare step).
   */
  async inLabStock(deps: ServiceDeps, ctx: AuthContext, labId: string, itemIds?: string[]) {
    requirePermission(ctx, 'centralRequest.read');
    if (!Uuid.safeParse(labId).success) return [];
    if (actorOf(ctx).labIds !== 'ALL') requireLabScope(ctx, labId);
    return inLabAllocationsAtLab(deps.db, labId, itemIds);
  },

  /* ---------- commands ---------- */

  /** CM asks a campus for items. Moves nothing. */
  create(deps: ServiceDeps, ctx: AuthContext, input: unknown, key: string) {
    return runCommand<CentralRequestCreated>(
      deps,
      ctx,
      {
        name: 'centralRequest.create',
        idempotencyKey: key,
        input,
        guard: () => requirePermission(ctx, 'centralRequest.create'),
      },
      async (tx, now) => {
        const req = parseInput(CreateCentralRequestInput, input);
        await requireUserPhone(tx, ctx.userId);
        const lab = (await lockLabs(tx, [req.labId], 'share')).get(req.labId);
        if (!lab) throw notFound('this campus');
        if (lab.lifecycle !== 'ACTIVE')
          throw new ServiceError(
            'LAB_NOT_ACTIVE',
            `${lab.name} is not active, so it can't be asked for items.`,
            { action: 'Choose an active campus.' },
          );
        if (!lab.labAssociateId)
          throw new ServiceError(
            'TRANSITION_NOT_ALLOWED',
            `${lab.name} has no Lab Manager to prepare the items.`,
            { action: 'Assign a Lab Manager to the campus first.' },
          );
        const seen = new Set<string>();
        for (const l of req.lines) {
          if (seen.has(l.itemId))
            throw new ServiceError('VALIDATION_FAILED', 'The same item was added twice.', {
              action: 'Add each item once, with the total quantity you want.',
            });
          seen.add(l.itemId);
          if (!(await itemsRepository.findById(tx, l.itemId)))
            throw new ServiceError('VALIDATION_FAILED', "We couldn't find one of the items.", {
              action: 'Refresh the page and choose the items again.',
            });
        }
        const { request } = await centralRequestsRepository.insert(
          tx,
          {
            labId: lab.id,
            requestedById: ctx.userId,
            reason: req.reason,
            instructions: req.instructions?.trim() || null,
            createdAt: now,
          },
          req.lines,
        );
        return {
          id: request.id,
          labId: request.labId,
          state: 'WAITING' as const,
          version: request.version,
        };
      },
    );
  },

  /**
   * The campus Lab Manager prepares the request: T-14 per pick into one new LAB_TO_CENTRAL shipment, and the
   * request becomes ACTIONED with that shipment — all in one transaction.
   */
  prepare(deps: ServiceDeps, ctx: AuthContext, id: string, input: unknown, key: string) {
    return runCommand<CentralRequestPrepared>(
      deps,
      ctx,
      {
        name: 'centralRequest.prepare',
        idempotencyKey: key,
        input: { id, input },
        guard: () => requirePermission(ctx, 'centralRequest.prepare'),
      },
      async (tx, now) => {
        const req = parseInput(PrepareCentralRequestInput, input);
        if (!Uuid.safeParse(id).success) throw notFound('this request');
        const found = await centralRequestsRepository.findById(tx, id);
        if (!found) throw notFound('this request');
        requireLabScope(ctx, found.request.labId, 'this request');
        const lab = (await lockLabs(tx, [found.request.labId], 'share')).get(found.request.labId);
        if (!lab || lab.labAssociateId !== ctx.userId) throw notFound('this request');

        // Serialise concurrent prepares of the same request; the second sees ACTIONED (first action wins).
        const request = await centralRequestsRepository.lockForUpdate(tx, id);
        if (request.state !== 'WAITING')
          throw new ServiceError('ITEM_CHANGED', 'This request has already been prepared.', {
            action: 'Refresh the page to see where the items are.',
          });
        if (request.version !== req.expectedVersion)
          throw new ConflictError('This request has changed since it was read.', request.version);
        if (lab.lifecycle !== 'ACTIVE')
          throw new ServiceError(
            'LAB_NOT_ACTIVE',
            `${lab.name} is not active. Items for the Central Store go through the closing hand-back.`,
          );

        assertDistinctPicks(req.picks);
        const requested = new Map(found.lines.map((l) => [l.itemId, l.quantity]));
        const pickedPerItem = new Map<string, number>();
        for (const pick of req.picks) {
          const a = await allocationsRepository.findById(tx, pick.allocationId);
          if (!a || a.labId !== lab.id) throw notFound('this item');
          if (!requested.has(a.itemId))
            throw new ServiceError('VALIDATION_FAILED', 'One of the items was not asked for.', {
              action: 'Choose only the items in the request.',
            });
          if (a.status !== 'IN_LAB')
            throw new ServiceError(
              a.status === 'RESERVED_FOR_STUDENT' ||
                a.status === 'HANDED_OVER' ||
                a.status === 'WITH_STUDENT' ||
                a.status === 'RETURNED'
                ? 'ITEM_WITH_STUDENT'
                : 'TRANSITION_NOT_ALLOWED',
              NON_PICKABLE_MESSAGE(a.status),
              { action: 'Choose items that are In lab.' },
            );
          pickedPerItem.set(a.itemId, (pickedPerItem.get(a.itemId) ?? 0) + pick.quantity);
        }
        let shortfall = false;
        for (const [itemId, asked] of requested) {
          const picked = pickedPerItem.get(itemId) ?? 0;
          if (picked > asked)
            throw new ServiceError(
              'VALIDATION_FAILED',
              `You chose ${picked} of an item, but the Central Manager asked for ${asked}.`,
              { action: 'Choose no more than was asked for.' },
            );
          if (picked < asked) shortfall = true;
        }
        const shortfallNote = req.shortfallNote?.trim() || null;
        if (shortfall && !shortfallNote)
          throw new ServiceError(
            'NOTE_REQUIRED',
            'You are sending fewer items than asked for, so a note is needed.',
            { action: 'Write a short note saying why, for the Central Manager.' },
          );

        const { shipment } = await shipmentsRepository.insert(
          tx,
          {
            kind: 'LAB_TO_CENTRAL',
            state: 'RESERVED',
            fromLabId: lab.id,
            toLabId: null,
            createdById: ctx.userId,
            senderId: ctx.userId,
            transferRequestId: null,
            centralRequestId: request.id,
            note: null,
            createdAt: now,
          },
          [],
        );
        const lines = await moveIntoShipment(tx, {
          action: 'PREPARE_FOR_CENTRAL',
          actor: actorOf(ctx),
          shipment,
          picks: req.picks,
          sourceLab: lab,
          correlationId: newCorrelationId(),
          now,
        });
        const actioned = await centralRequestsRepository.markActioned(
          tx,
          request.id,
          request.version,
          {
            actionedById: ctx.userId,
            actionedAt: now,
            resultingShipmentId: shipment.id,
            shortfallNote: shortfall ? shortfallNote : null,
          },
        );
        return {
          requestId: actioned.id,
          requestVersion: actioned.version,
          shortfall,
          shipment: shipmentEntity(shipment, lines),
        };
      },
    );
  },

  /** The campus Lab Manager marks a prepared LAB_TO_CENTRAL shipment shipped (T-15 per line). */
  ship(deps: ServiceDeps, ctx: AuthContext, shipmentId: string, input: unknown, key: string) {
    return runCommand<Shipment>(
      deps,
      ctx,
      {
        name: 'centralRequest.ship',
        idempotencyKey: key,
        input: { shipmentId, input },
        guard: () => requirePermission(ctx, 'centralRequest.prepare'),
      },
      async (tx, now) => {
        const { expectedVersion } = parseInput(ShipToCentralInput, input);
        if (!Uuid.safeParse(shipmentId).success) throw notFound('this shipment');
        const found = await shipmentsRepository.findById(tx, shipmentId);
        if (!found || found.shipment.kind !== 'LAB_TO_CENTRAL') throw notFound('this shipment');
        requireLabScope(ctx, found.shipment.fromLabId, 'this shipment');
        const shipment = await shipmentsRepository.lockForUpdate(tx, shipmentId, expectedVersion);
        if (shipment.state !== 'RESERVED')
          throw new ServiceError('ITEM_CHANGED', 'These items were already shipped.', {
            action: 'Refresh the page to see where they are.',
          });
        const from = (await lockLabs(tx, [shipment.fromLabId], 'share')).get(shipment.fromLabId!);
        const correlationId = newCorrelationId();
        for (const line of found.lines) {
          const r = await transition(tx, {
            action: 'SHIP_TO_CENTRAL',
            actor: actorOf(ctx),
            allocationId: line.allocationId,
            sourceLab: from,
            shipment: { id: shipment.id, kind: shipment.kind },
            correlationId,
            now,
          });
          if (r.before.shipmentId !== shipment.id)
            throw new ServiceError('ITEM_CHANGED', 'This item is not part of this shipment.', {
              action: 'Refresh the page to see where it is.',
            });
        }
        const updated = await shipmentsRepository.update(tx, shipment.id, shipment.version, {
          state: 'IN_TRANSIT',
          shippedAt: now,
        });
        return shipmentEntity(updated, found.lines);
      },
    );
  },
};
