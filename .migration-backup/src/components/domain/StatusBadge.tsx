import {
  INVENTORY_STATUS_LABEL,
  LAB_LIFECYCLE_LABEL,
  type AccountStatus,
  type AuditMark,
  type InventoryStatus,
  type LabLifecycle,
} from '@/contracts';
import { Badge, type Tone } from '@/components/ui/Badge';

/** Fixed status → tone + shape mapping (DESIGN_TOKENS §1). Six tones, never colour alone. */
const STATUS_STYLE: Record<InventoryStatus, [Tone, string]> = {
  WITH_CENTRAL_MANAGER: ['neutral', '●'],
  IN_TRANSIT: ['warning', '→'],
  IN_LAB: ['success', '●'],
  RESERVED_FOR_STUDENT: ['reserved', '◆'],
  HANDED_OVER: ['warning', '→'],
  WITH_STUDENT: ['info', '●'],
  RETURNED: ['warning', '←'],
  RESERVED_FOR_TRANSFER: ['reserved', '◆'],
  FLAGGED: ['danger', '▲'],
};

export function StatusBadge({ status, quantity }: { status: InventoryStatus; quantity?: number }) {
  const [tone, marker] = STATUS_STYLE[status];
  return (
    <Badge tone={tone} marker={marker}>
      {quantity !== undefined ? `${quantity} × ` : ''}
      {INVENTORY_STATUS_LABEL[status]}
    </Badge>
  );
}

const LIFECYCLE_TONE: Record<LabLifecycle, Tone> = {
  ACTIVE: 'success',
  CLOSING: 'warning',
  DEACTIVATED: 'neutral',
};

/** Lab lifecycle uses a square marker so it is never confused with item status. */
export function LabStatusBadge({ lifecycle }: { lifecycle: LabLifecycle }) {
  return (
    <Badge tone={LIFECYCLE_TONE[lifecycle]} marker="■">
      {LAB_LIFECYCLE_LABEL[lifecycle]}
    </Badge>
  );
}

export function AccountBadge({ status }: { status: AccountStatus }) {
  return (
    <Badge tone={status === 'ACTIVE' ? 'success' : 'neutral'}>
      {status === 'ACTIVE' ? 'Active' : 'Deactivated'}
    </Badge>
  );
}

export function MarkBadge({ mark }: { mark: AuditMark | null }) {
  if (!mark) return <Badge>Not marked</Badge>;
  return mark === 'PRESENT' ? (
    <Badge tone="success" marker="●">
      Present
    </Badge>
  ) : (
    <Badge tone="danger" marker="▲">
      Missing
    </Badge>
  );
}
