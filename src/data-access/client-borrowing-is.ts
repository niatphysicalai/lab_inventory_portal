/**
 * Browser command helpers for Instructor and Student borrowing actions.
 * Every call goes through the shared `send()` helper (same-origin cookie, CSRF Origin, Idempotency-Key).
 */
import type { RequestStatus, UUID } from '@/contracts';
import { send } from '@/data-access/client';

export function createStudentRequest(
  input: { itemId: UUID; quantity: number; reason: string },
  idempotencyKey: string,
) {
  return send<{ requestId: UUID; status: RequestStatus; version: number }>(
    'POST',
    '/student-requests',
    { json: input },
    idempotencyKey,
  );
}

export function cancelStudentRequest(requestId: UUID, version: number, idempotencyKey: string) {
  return send<{ requestId: UUID; status: RequestStatus; version: number }>(
    'POST',
    `/student-requests/${requestId}/cancel`,
    { json: { version } },
    idempotencyKey,
  );
}

export function approveStudentRequest(
  requestId: UUID,
  version: number,
  dueDate: string | undefined,
  idempotencyKey: string,
) {
  return send<{ requestId: UUID; status: RequestStatus; version: number; reserved: number }>(
    'POST',
    `/student-requests/${requestId}/approve`,
    { json: { version, ...(dueDate ? { dueDate } : {}) } },
    idempotencyKey,
  );
}

export function rejectStudentRequest(
  requestId: UUID,
  version: number,
  note: string,
  idempotencyKey: string,
) {
  return send<{ requestId: UUID; status: RequestStatus; version: number }>(
    'POST',
    `/student-requests/${requestId}/reject`,
    { json: { version, note } },
    idempotencyKey,
  );
}

export function acceptStudentHandover(requestId: UUID, version: number, idempotencyKey: string) {
  return send<{ requestId: UUID; quantity: number }>(
    'POST',
    `/student-requests/${requestId}/accept`,
    { json: { version } },
    idempotencyKey,
  );
}

export function startStudentReturn(requestId: UUID, version: number, idempotencyKey: string) {
  return send<{ requestId: UUID; quantity: number }>(
    'POST',
    `/student-requests/${requestId}/return`,
    { json: { version } },
    idempotencyKey,
  );
}
