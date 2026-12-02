/**
 * Staff replacement — reassigning inventory (FR-04, W10). Product-owner decision 2026-12-02 (Q-12):
 * everything the outgoing Lab Associate is responsible for at that lab moves to the incoming one — In lab,
 * Reserved for student, Handed over, Reserved for transfer, and In transit or Flagged where they are the
 * sender — all at once, in one transaction, with one permanent history line per allocation.
 * Status, quantity and lab never change here; only the responsible person does.
 * Open tasks follow the lab (incoming shipments, transfers to ship, returns are found by lab, not by person).
 */
import { allocationsRepository, historyRepository, type DbExecutor } from '@/server/repositories';
import { allocationsHeldFor } from '@/server/repositories/read';

export async function reassignLabHoldings(
  tx: DbExecutor,
  args: {
    labId: string;
    fromUserId: string;
    toUserId: string;
    actorId: string;
    now: Date;
    correlationId: string;
  },
): Promise<{ allocations: number; units: number }> {
  const held = await allocationsHeldFor(tx, args.fromUserId, args.labId);
  if (!held.length) return { allocations: 0, units: 0 };
  const updated = await allocationsRepository.reassignResponsibility(
    tx,
    held.map((a) => ({ allocationId: a.id, expectedVersion: a.version })),
    args.toUserId,
  );
  await historyRepository.append(
    tx,
    updated.map((a) => ({
      occurredAt: args.now,
      eventType: 'RESPONSIBILITY_REASSIGNED' as const,
      actorId: args.actorId,
      itemId: a.itemId,
      allocationId: a.id,
      quantity: a.quantity,
      fromStatus: a.status,
      toStatus: a.status,
      fromResponsibleId: args.fromUserId,
      toResponsibleId: args.toUserId,
      fromLabId: a.labId,
      toLabId: a.labId,
      note: 'Staff replaced on the lab',
      shipmentId: a.shipmentId,
      studentRequestId: a.studentRequestId,
      correlationId: args.correlationId,
    })),
  );
  return { allocations: updated.length, units: updated.reduce((n, a) => n + a.quantity, 0) };
}
