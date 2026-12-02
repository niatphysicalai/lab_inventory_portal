/**
 * Lab hand-back (FR-03, W8). While a lab is Closing, its Lab Associate ships In lab stock back (T-08; they stay
 * responsible while it travels). The Central Manager receives it through the shared receipt service
 * (shipmentsService.receive): accepted units → With Central Manager (T-04), missing or damaged → Flagged with
 * the Lab Associate still responsible (T-05). Accepting the last item finishes the lab's deactivation.
 */
import type { AuthContext } from '@/contracts/auth/context';
import { CreateHandbackRequest } from '@/contracts/api/shipments';
import type { Shipment } from '@/contracts/domain/entities';
import { shipmentsRepository } from '@/server/repositories';
import { listShipmentSummaries } from '@/server/repositories/read';
import { runCommand } from '@/server/services/shared/command';
import { actorOf, requirePermission, type ServiceDeps } from '@/server/services/shared/context';
import { ServiceError, notFound } from '@/server/services/shared/errors';
import { parseInput } from '@/server/services/shared/mappers';
import { lockLabs, newCorrelationId } from '@/server/services/shared/transition';
import { alertCentralManagers, moveIntoShipment } from '@/server/services/movement/shared';
import { shipmentEntity, shipmentSummaryView } from '@/server/services/movement/shipments-service';

export const handbacksService = {
  /** Items on their way back from closing labs (CM "Incoming"). */
  async listIncoming(deps: ServiceDeps, ctx: AuthContext) {
    requirePermission(ctx, 'handback.receive');
    const { rows } = await listShipmentSummaries(
      deps.db,
      { kind: 'LAB_HANDBACK', state: 'IN_TRANSIT' },
      { page: 1, pageSize: 100 },
    );
    return rows.map(shipmentSummaryView);
  },

  /** Shared operation (Lab Associate of a Closing lab, T-08). */
  ship(deps: ServiceDeps, ctx: AuthContext, input: unknown, key: string) {
    return runCommand<Shipment>(
      deps,
      ctx,
      {
        name: 'handback.ship',
        idempotencyKey: key,
        input,
        guard: () => requirePermission(ctx, 'handback.ship'),
      },
      async (tx, now) => {
        const req = parseInput(CreateHandbackRequest, input);
        const actor = actorOf(ctx);
        const labId = actor.labIds === 'ALL' ? undefined : actor.labIds[0];
        if (!labId) throw new ServiceError('FORBIDDEN', 'You are not assigned to a lab.');
        const lab = (await lockLabs(tx, [labId], 'share')).get(labId);
        if (!lab) throw notFound('your lab');
        if (lab.lifecycle !== 'CLOSING')
          throw new ServiceError(
            'LAB_NOT_CLOSING',
            `${lab.name} is not closing, so items can't be sent back.`,
          );
        const { shipment } = await shipmentsRepository.insert(
          tx,
          {
            kind: 'LAB_HANDBACK',
            state: 'IN_TRANSIT',
            fromLabId: lab.id,
            toLabId: null,
            createdById: ctx.userId,
            senderId: ctx.userId,
            createdAt: now,
            shippedAt: now,
          },
          [],
        );
        const lines = await moveIntoShipment(tx, {
          action: 'SHIP_HANDBACK',
          actor,
          shipment,
          picks: req.lines,
          sourceLab: lab,
          correlationId: newCorrelationId(),
          now,
        });
        await alertCentralManagers(tx, {
          type: 'HANDBACK_SHIPPED',
          subjectType: 'shipment',
          subjectId: shipment.id,
          now,
        });
        return shipmentEntity(shipment, lines);
      },
    );
  },
};
