/** Shipments, receiving and hand-backs — API_CONTRACTS.md §9.5–9.6. */
import { z } from 'zod';
import {
  FLAG_REASONS,
  SHIPMENT_KINDS,
  SHIPMENT_STATES,
  type ShipmentKind,
  type ShipmentState,
} from '@/contracts/domain/enums';
import type { ISODateTime, UUID } from '@/contracts/domain/entities';
import { ExpectedVersion, ListQuery, Note, Uuid } from '@/contracts/api/common';

export const AllocationPick = z.object({
  allocationId: Uuid,
  expectedVersion: ExpectedVersion,
  quantity: z.number().int().min(1),
});
export type AllocationPick = z.infer<typeof AllocationPick>;

/** FR-08: CM sends allocations that are With Central Manager. Target-lab rules pending Q-27. */
/** D-029: optional delivery note (max 500) shown on the shipment and its history. */
export const ShipmentNote = z.string().trim().max(500).optional();

/**
 * FR-08: CM sends allocations that are With Central Manager. Target-lab rules pending Q-27.
 * D-029: may fulfil a Lab Associate's request from the Central Store (`transferRequestId`); the request must be
 * Waiting and come from the receiving lab, and is marked actioned in the same transaction.
 */
export const CreateShipmentRequest = z.object({
  toLabId: Uuid,
  lines: z.array(AllocationPick).min(1),
  note: ShipmentNote,
  transferRequestId: Uuid.optional(),
  transferRequestVersion: z.number().int().min(1).optional(),
});
export type CreateShipmentRequest = z.infer<typeof CreateShipmentRequest>;

export const ShipmentListQuery = ListQuery.extend({
  kind: z.enum(SHIPMENT_KINDS).optional(),
  state: z.enum(SHIPMENT_STATES).optional(),
  labId: Uuid.optional(),
  direction: z.enum(['INCOMING', 'OUTGOING']).optional(),
});
export type ShipmentListQuery = z.infer<typeof ShipmentListQuery>;

/** FR-09: accepted + flagged must equal the quantity sent (checked in the service); a note is required when flagged > 0. */
export const ReceiptLine = z
  .object({
    shipmentLineId: Uuid,
    quantityAccepted: z.number().int().min(0),
    quantityFlagged: z.number().int().min(0),
    flagReason: z.enum(FLAG_REASONS).optional(),
    flagNote: Note.optional(),
    flagPhotoId: Uuid.optional(),
  })
  .refine(
    (l) => l.quantityFlagged === 0 || (l.flagNote !== undefined && l.flagReason !== undefined),
    { message: 'A reason and a note are required for flagged items.', path: ['flagNote'] },
  );
export type ReceiptLine = z.infer<typeof ReceiptLine>;

export const ReceiveShipmentRequest = z.object({
  expectedVersion: ExpectedVersion,
  lines: z.array(ReceiptLine).min(1),
});
export type ReceiveShipmentRequest = z.infer<typeof ReceiveShipmentRequest>;

/** Closing-lab hand-back (LA). Route built in M3; service in M2. */
export const CreateHandbackRequest = z.object({ lines: z.array(AllocationPick).min(1) });
export type CreateHandbackRequest = z.infer<typeof CreateHandbackRequest>;

export interface ShipmentSummary {
  id: UUID;
  kind: ShipmentKind;
  state: ShipmentState;
  fromLab: { id: UUID; name: string } | null;
  toLab: { id: UUID; name: string } | null;
  sender: { id: UUID; name: string };
  lineCount: number;
  /** D-029 */
  note?: string | null;
  transferRequestId?: UUID | null;
  createdAt: ISODateTime;
  shippedAt: ISODateTime | null;
  completedAt: ISODateTime | null;
  version: number;
}
