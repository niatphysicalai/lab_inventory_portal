/**
 * Read model for the Lab Manager "Closing" screen (FR-03, W8). Shows what must happen before a Closing lab
 * can be deactivated. Sending items back goes through `handbacksService.ship`; the Central Manager's receipt
 * finishes the deactivation (`labs/closure.ts`). Nothing here changes data.
 */
import type { AuthContext } from '@/contracts/auth/context';
import type { InventoryStatus } from '@/contracts/domain/enums';
import type { LmClosingSummary, LmClosingView } from '@/data-access/views-lm-audits';
import type { ClosureBlocker } from '@/domain/labs/lifecycle';
import { labsRepository } from '@/server/repositories';
import { labHoldings } from '@/server/repositories/audit/run-records';
import { listShipmentSummaries } from '@/server/repositories/read';
import { ownLabId } from '@/server/services/audit/audit-run-service';
import { blockersFor } from '@/server/services/labs/closure';
import { requirePermission, type ServiceDeps } from '@/server/services/shared/context';
import { notFound } from '@/server/services/shared/errors';
import { iso } from '@/server/services/shared/mappers';

/** Items students hold, were given or asked for: all must come back to the lab before it can close. */
const STUDENT_STATUSES: InventoryStatus[] = [
  'RESERVED_FOR_STUDENT',
  'HANDED_OVER',
  'WITH_STUDENT',
  'RETURNED',
];

const blockerText = (b: ClosureBlocker): string => {
  switch (b.kind) {
    case 'WITH_STUDENT':
      return `${b.units} unit${b.units === 1 ? '' : 's'} still with students. They must be returned.`;
    case 'OPEN_REQUESTS':
      return `${b.units} student request${b.units === 1 ? ' is' : 's are'} still open.`;
    case 'INCOMING':
      return `${b.units} unit${b.units === 1 ? ' is' : 's are'} still on the way to this lab.`;
    default:
      return b.status === 'IN_LAB'
        ? `${b.units} unit${b.units === 1 ? '' : 's'} still in the lab. Send them back to the Central Manager.`
        : `${b.units} unit${b.units === 1 ? '' : 's'} not settled yet (${b.status?.toLowerCase().replace(/_/g, ' ')}).`;
  }
};

export const closingViewService = {
  async get(deps: ServiceDeps, ctx: AuthContext): Promise<LmClosingView> {
    requirePermission(ctx, 'handback.ship');
    const lab = await labsRepository.findById(deps.db, ownLabId(ctx));
    if (!lab) throw notFound('your lab');
    const [students, inLab, sent, blockers] = await Promise.all([
      labHoldings(deps.db, lab.id, STUDENT_STATUSES),
      labHoldings(deps.db, lab.id, ['IN_LAB']),
      listShipmentSummaries(
        deps.db,
        { kind: 'LAB_HANDBACK', labId: lab.id, direction: 'OUTGOING' },
        { page: 1, pageSize: 100 },
      ),
      blockersFor(deps.db, lab.id),
    ]);
    return {
      lab: { id: lab.id, name: lab.name, lifecycle: lab.lifecycle },
      studentItems: students.map((s) => ({
        allocationId: s.allocationId,
        itemName: s.itemName,
        quantity: s.quantity,
        status: s.status,
        studentName: s.studentName,
      })),
      stockToSend: inLab.map((s) => ({
        allocationId: s.allocationId,
        version: s.version,
        itemId: s.itemId,
        itemName: s.itemName,
        quantity: s.quantity,
      })),
      handbacks: sent.rows.map((h) => ({
        id: h.id,
        state: h.state,
        shippedAt: iso(h.shippedAt),
        units: h.units,
        unitsAccepted: h.unitsAccepted,
        unitsFlagged: h.unitsFlagged,
        itemsSummary: h.itemsSummary,
      })),
      blockers: lab.lifecycle === 'CLOSING' ? blockers.map(blockerText) : [],
    };
  },

  async summary(deps: ServiceDeps, ctx: AuthContext): Promise<LmClosingSummary> {
    const v = await this.get(deps, ctx);
    if (v.lab.lifecycle !== 'CLOSING')
      return { closing: false, studentUnits: 0, unitsToSend: 0, handbacksInTransit: 0 };
    return {
      closing: true,
      studentUnits: v.studentItems.reduce((n, s) => n + s.quantity, 0),
      unitsToSend: v.stockToSend.reduce((n, s) => n + s.quantity, 0),
      handbacksInTransit: v.handbacks.filter((h) => h.state === 'IN_TRANSIT').length,
    };
  },
};
