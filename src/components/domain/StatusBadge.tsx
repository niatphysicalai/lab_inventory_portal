import {
  ArrowRight,
  Ban,
  Bookmark,
  CheckCircle2,
  Clock,
  Package,
  PackageCheck,
  TriangleAlert,
  Truck,
  Undo2,
  UserCheck,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import {
  INVENTORY_STATUS_LABEL,
  LAB_LIFECYCLE_LABEL,
  REQUEST_STATUS_LABEL,
  type AccountStatus,
  type AuditMark,
  type InventoryStatus,
  type LabLifecycle,
  type RequestStatus,
} from '@/contracts';
import { Badge, type Tone } from '@/components/ui/Badge';

/** Fixed inventory status → semantic tone + icon mapping. Colour is never the only signal. */
const STATUS_STYLE: Record<InventoryStatus, [Tone, LucideIcon]> = {
  WITH_CENTRAL_MANAGER: ['neutral', Package],
  IN_TRANSIT: ['warning', Truck],
  IN_LAB: ['success', CheckCircle2],
  RESERVED_FOR_STUDENT: ['reserved', Bookmark],
  HANDED_OVER: ['warning', ArrowRight],
  WITH_STUDENT: ['info', UserCheck],
  RETURNED: ['warning', Undo2],
  RESERVED_FOR_TRANSFER: ['reserved', Bookmark],
  FLAGGED: ['danger', TriangleAlert],
};

export function StatusBadge({ status, quantity }: { status: InventoryStatus; quantity?: number }) {
  const [tone, icon] = STATUS_STYLE[status];
  return (
    <Badge tone={tone} icon={icon}>
      {quantity !== undefined ? `${quantity} × ` : ''}
      {INVENTORY_STATUS_LABEL[status]}
    </Badge>
  );
}

const LIFECYCLE_STYLE: Record<LabLifecycle, [Tone, LucideIcon]> = {
  ACTIVE: ['success', CheckCircle2],
  CLOSING: ['warning', TriangleAlert],
  DEACTIVATED: ['neutral', Ban],
};

export function LabStatusBadge({ lifecycle }: { lifecycle: LabLifecycle }) {
  const [tone, icon] = LIFECYCLE_STYLE[lifecycle];
  return (
    <Badge tone={tone} icon={icon}>
      {LAB_LIFECYCLE_LABEL[lifecycle]}
    </Badge>
  );
}

export function AccountBadge({ status }: { status: AccountStatus }) {
  return (
    <Badge
      tone={status === 'ACTIVE' ? 'success' : 'neutral'}
      icon={status === 'ACTIVE' ? CheckCircle2 : Ban}
    >
      {status === 'ACTIVE' ? 'Active' : 'Deactivated'}
    </Badge>
  );
}

export function MarkBadge({ mark }: { mark: AuditMark | null }) {
  if (!mark) return <Badge icon={Clock}>Not marked</Badge>;
  return mark === 'PRESENT' ? (
    <Badge tone="success" icon={CheckCircle2}>
      Present
    </Badge>
  ) : (
    <Badge tone="danger" icon={TriangleAlert}>
      Missing
    </Badge>
  );
}

const REQUEST_STATUS_STYLE: Record<RequestStatus, [Tone, LucideIcon]> = {
  WAITING: ['warning', Clock],
  APPROVED: ['reserved', Bookmark],
  HANDED_OVER: ['info', ArrowRight],
  CLOSED: ['success', CheckCircle2],
  REJECTED: ['danger', XCircle],
  CANCELLED: ['neutral', Ban],
};

/** Status badge for student borrowing requests using semantic icons instead of dots. */
export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  const [tone, icon] = REQUEST_STATUS_STYLE[status];
  return (
    <Badge tone={tone} icon={icon}>
      {REQUEST_STATUS_LABEL[status]}
    </Badge>
  );
}

/** Semantic icon for a student request's live progress summary across Student views. */
export function studentProgressIcon(record: {
  status: RequestStatus;
  units: Partial<Record<InventoryStatus, number>>;
  problemRecorded?: boolean;
}): LucideIcon {
  if (record.status === 'WAITING') return Clock;
  if (record.status === 'REJECTED') return XCircle;
  if (record.status === 'CANCELLED') return Ban;
  if ((record.units.HANDED_OVER ?? 0) > 0) return PackageCheck;
  if ((record.units.WITH_STUDENT ?? 0) > 0) return UserCheck;
  if ((record.units.RETURNED ?? 0) > 0) return record.problemRecorded ? TriangleAlert : Undo2;
  if (record.status === 'APPROVED') return Bookmark;
  return CheckCircle2;
}
