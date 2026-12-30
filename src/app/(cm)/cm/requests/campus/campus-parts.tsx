import type {
  CentralRequestProgressView,
  CentralRequestStage,
} from '@/data-access/views-lm-movement';
import { formatCount } from '@/client/format';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Badge } from '@/components/ui/Badge';

/** Steps shown on a Central Manager request to a campus (D-030). */
export const CAMPUS_REQUEST_STEPS = ['Asked', 'Prepared', 'In transit', 'Received'];

/** Stepper position (1-based; past the last step when received, so every step shows as done). */
export const stageIndex = (stage: CentralRequestStage) =>
  ({ WAITING: 2, PREPARED: 3, IN_TRANSIT: 4, RECEIVED: 5 })[stage];

const managerName = (r: CentralRequestProgressView) =>
  r.labManager?.name ?? `the Lab Manager at ${r.lab.name}`;

/** One line saying where a request is and who acts next. */
export function stageText(r: CentralRequestProgressView): string {
  switch (r.stage) {
    case 'WAITING':
      return `Waiting for ${managerName(r)} to prepare`;
    case 'PREPARED':
      return `Prepared — waiting for ${r.shipment?.sender.name ?? managerName(r)} to ship`;
    case 'IN_TRANSIT':
      return 'In transit to the Central Store — waiting for you to accept';
    case 'RECEIVED':
      return 'Received at the Central Store';
  }
}

/** Status cell: the item status of the units (exact names) plus the request step in plain words. */
export function CampusRequestProgress({ r }: { r: CentralRequestProgressView }) {
  const s = r.shipment;
  return (
    <>
      {r.stage === 'WAITING' ? (
        <Badge tone="warning">Waiting</Badge>
      ) : r.stage === 'PREPARED' && s ? (
        <StatusBadge status="RESERVED_FOR_TRANSFER" quantity={s.units} />
      ) : r.stage === 'IN_TRANSIT' && s ? (
        <StatusBadge status="IN_TRANSIT" quantity={s.units - s.unitsReceived} />
      ) : (
        <Badge tone="success">Received</Badge>
      )}
      {r.partlySent ? (
        <>
          {' '}
          <Badge tone="info">Partly sent</Badge>
        </>
      ) : null}
      <span className="mt-1.5 block text-xs font-normal text-ink-2">{stageText(r)}</span>
      {s && s.unitsReceived ? (
        <span className="mt-1 block text-xs font-normal text-ink-2">
          {formatCount(s.unitsAccepted)} accepted (With Central Manager)
          {s.unitsFlagged ? (
            <>
              {' '}
              · <span className="text-danger-fg">{formatCount(s.unitsFlagged)} Flagged</span>
            </>
          ) : null}
        </span>
      ) : null}
    </>
  );
}

export const requestItemsText = (r: CentralRequestProgressView) =>
  r.lines
    .map(
      (l) =>
        `${formatCount(l.quantity)} × ${l.itemName}${l.serialOrTag ? ` (${l.serialOrTag})` : ''}`,
    )
    .join(', ');
