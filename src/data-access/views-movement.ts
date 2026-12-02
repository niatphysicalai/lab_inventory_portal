/**
 * View types for Send to lab, Requests and Movements in progress (CM refinement, D-029). Owned by the movement
 * agent; screens import them alongside `src/data-access/views.ts`.
 */
import type { LabLifecycle, UUID } from '@/contracts';
import type { NamedRef, ShipmentSummaryView } from '@/data-access/views';

/** A movement (Central Store shipment or campus-to-campus transfer) with what has been received so far. */
export interface MovementView extends ShipmentSummaryView {
  /** Units accepted / flagged on received lines. */
  unitsAccepted: number;
  unitsFlagged: number;
  /** The receiving lab's current Lab Associate (who accepts), if any. */
  receiver: NamedRef | null;
}

export interface MovementQuery {
  /** true: only movements not yet completed (Reserved or In transit). */
  open?: boolean;
  /** Only these shipments (e.g. the movements that fulfilled decided requests). */
  ids?: UUID[];
}

/** Request review: a campus that holds an item In lab (read-only; reserves nothing). */
export interface InLabHolderView {
  itemId: UUID;
  lab: NamedRef & { lifecycle: LabLifecycle };
  labAssociate: NamedRef | null;
  quantity: number;
}
