/**
 * Browser commands for Lab Manager movement pages (D-030). Each is one HTTP call to `/api/v1` through the shared
 * `send()` (idempotency key per user intent; plain-language errors returned as-is for the screen).
 * Receiving uses the shared `receiveShipment` from src/data-access/client.ts.
 */
import type {
  AllocationPick,
  CreateTransferRequestRequest,
  Shipment,
  TransferRequest,
  UUID,
} from '@/contracts';
import { send } from '@/data-access/client';

export { receiveShipment } from '@/data-access/client';

export interface PrepareCentralRequestBody {
  expectedVersion: number;
  picks: AllocationPick[];
  shortfallNote?: string;
}

export interface PrepareCentralRequestResult {
  requestId: UUID;
  requestVersion: number;
  shortfall: boolean;
  shipment: Shipment;
}

/** Prepare the items the Central Manager asked for (In lab → Reserved for transfer). */
export const prepareCentralRequest = (id: UUID, body: PrepareCentralRequestBody, key: string) =>
  send<PrepareCentralRequestResult>('POST', `/central-requests/${id}/prepare`, { json: body }, key);

/** Mark a prepared shipment to the Central Store as shipped (Reserved for transfer → In transit). */
export const shipToCentral = (shipmentId: UUID, body: { expectedVersion: number }, key: string) =>
  send<Shipment>('POST', `/shipments/${shipmentId}/ship-to-central`, { json: body }, key);

/** Mark an authorised transfer to another campus as shipped (Reserved for transfer → In transit). */
export const shipTransfer = (shipmentId: UUID, body: { expectedVersion: number }, key: string) =>
  send<Shipment>('POST', `/transfers/${shipmentId}/ship`, { json: body }, key);

/** Ask the Central Manager for items (FR-10). The destination is always the Lab Manager's own campus. */
export const createTransferRequest = (body: CreateTransferRequestRequest, key: string) =>
  send<TransferRequest>('POST', '/lm/transfer-requests', { json: body }, key);
