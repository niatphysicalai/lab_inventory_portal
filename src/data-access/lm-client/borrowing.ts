/**
 * Browser commands for Lab Manager hand-over and returns (FR-14, FR-15, D-030). Every command is an HTTP call to
 * `/api/v1` through the shared `send()` (idempotency key, plain-language error envelope).
 */
import type { PhotoUploadResponse } from '@/contracts';
import type { PhotoStep } from '@/contracts/domain/enums';
import { send } from '@/data-access/client';
import type {
  AcceptReturnInput,
  AcceptReturnResult,
  HandOverInput,
  HandOverResult,
  ReturnProblemInput,
  ReturnProblemResult,
} from '@/data-access/views-lm-borrowing';

export const handOver = (requestId: string, input: HandOverInput, key: string) =>
  send<HandOverResult>('POST', `/student-requests/${requestId}/handover`, { json: input }, key);

export const cancelHandOver = (
  requestId: string,
  input: { version?: number; note: string },
  key: string,
) =>
  send<{ requestId: string; status: 'CANCELLED'; version: number }>(
    'POST',
    `/student-requests/${requestId}/cancel-handover`,
    { json: input },
    key,
  );

export const acceptReturn = (requestId: string, input: AcceptReturnInput, key: string) =>
  send<AcceptReturnResult>('POST', `/returns/${requestId}/accept`, { json: input }, key);

export const reportReturnProblem = (requestId: string, input: ReturnProblemInput, key: string) =>
  send<ReturnProblemResult>('POST', `/returns/${requestId}/problem`, { json: input }, key);

/** Uploads one image for a photo step; the server checks its real type and size. */
export const uploadStepPhoto = (file: File, step: PhotoStep, key: string) => {
  const form = new FormData();
  form.append('file', file);
  form.append('step', step);
  return send<PhotoUploadResponse>('POST', '/photos', { form }, key);
};

/** Stable per-step uploaders (for `useCommand`, which expects a stable function). */
export const uploadHandoverPhoto = (file: File, key: string) =>
  uploadStepPhoto(file, 'HAND_OVER', key);
export const uploadReturnPhoto = (file: File, key: string) => uploadStepPhoto(file, 'RETURN', key);
