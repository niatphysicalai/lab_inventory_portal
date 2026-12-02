/** Transfer requests and transfers — API_CONTRACTS.md §9.7. */
import { z } from 'zod';
import { TRANSFER_REQUEST_STATES } from '@/contracts/domain/enums';
import { ExpectedVersion, ListQuery, Note, Uuid } from '@/contracts/api/common';
import { AllocationPick, ShipmentNote } from '@/contracts/api/shipments';

export const TransferRequestListQuery = ListQuery.extend({
  state: z.enum(TRANSFER_REQUEST_STATES).optional(),
  labId: Uuid.optional(),
});
export type TransferRequestListQuery = z.infer<typeof TransferRequestListQuery>;

/** LA request (route in M3). Line shape pending Q-08. */
export const CreateTransferRequestRequest = z.object({
  lines: z
    .array(
      z.object({
        description: z.string().trim().min(1).max(200),
        itemId: Uuid.optional(),
        quantity: z.number().int().min(1),
      }),
    )
    .min(1),
  reason: z.string().trim().min(1).max(500),
});
export type CreateTransferRequestRequest = z.infer<typeof CreateTransferRequestRequest>;

export const DeclineTransferRequestRequest = z.object({
  expectedVersion: ExpectedVersion,
  note: Note,
});
export type DeclineTransferRequestRequest = z.infer<typeof DeclineTransferRequestRequest>;

/** CM starts a transfer → Reserved for transfer (T-07). */
export const StartTransferRequest = z
  .object({
    fromLabId: Uuid,
    toLabId: Uuid,
    transferRequestId: Uuid.optional(),
    lines: z.array(AllocationPick).min(1),
    /** D-029 */
    note: ShipmentNote,
  })
  .refine((r) => r.fromLabId !== r.toLabId, {
    message: 'The receiving lab must be different from the supplying lab.',
    path: ['toLabId'],
  });
export type StartTransferRequest = z.infer<typeof StartTransferRequest>;

/** Source LA marks shipped (T-13). Route in M3. */
export const ShipTransferRequest = z.object({ expectedVersion: ExpectedVersion });
export type ShipTransferRequest = z.infer<typeof ShipTransferRequest>;
