/**
 * Service errors and the single mapping from any thrown error to the API error body
 * (docs/backend/ERROR_HANDLING.md). Messages are plain language (PRD §7): what is wrong, what to do next.
 */
import type { ApiError, ErrorCode } from '@/contracts/api/common';
import { isDomainError } from '@/domain/errors';
import {
  ConflictError,
  NotFoundError,
  QuantityError,
  PG_CHECK_VIOLATION,
  PG_FOREIGN_KEY_VIOLATION,
  PG_RESTRICT_VIOLATION,
  PG_UNIQUE_VIOLATION,
  dbConstraint,
  dbErrorCode,
} from '@/server/repositories/types';

export type ApiErrorBody = ApiError['error'];

export class ServiceError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly extra: Omit<ApiErrorBody, 'code' | 'message' | 'requestId'> = {},
  ) {
    super(message);
    this.name = 'ServiceError';
  }
}

const DUPLICATE_MESSAGES: Record<string, [string, string]> = {
  users_email_unique: [
    'This email address is already used by another person.',
    'Use a different email address.',
  ],
  labs_college_key_unique: [
    'A lab already exists for this college. Each college has one lab.',
    'Check the college, or edit the existing lab.',
  ],
  labs_lab_associate_unique: [
    'This Lab Associate is already assigned to another lab.',
    'Choose a Lab Associate who has no lab, or replace them on their current lab first.',
  ],
  items_serial_or_tag_unique: [
    'This serial or tag number is already used by another item.',
    'Check the number and try again.',
  ],
  day_end_lab_day_unique: ['This day is already closed for this lab.', 'Refresh to see it.'],
};

function messageOf(error: unknown): string {
  let e: unknown = error;
  const parts: string[] = [];
  for (let d = 0; e && d < 4; d++) {
    const m = (e as { message?: unknown }).message;
    if (typeof m === 'string') parts.push(m);
    e = (e as { cause?: unknown }).cause;
  }
  return parts.join(' | ');
}

/** Maps anything thrown inside a service to the API error body. Unknown errors become INTERNAL. */
export function toApiError(error: unknown, requestId: string): ApiErrorBody {
  if (error instanceof ServiceError)
    return { code: error.code, message: error.message, ...error.extra, requestId };
  if (isDomainError(error))
    return {
      code: error.code,
      message: error.message,
      ...(error.action ? { action: error.action } : {}),
      ...(error.details?.rowErrors ? { rowErrors: error.details.rowErrors } : {}),
      ...(error.details?.fieldErrors ? { fieldErrors: error.details.fieldErrors } : {}),
      requestId,
    };
  if (error instanceof ConflictError)
    return {
      code: 'ITEM_CHANGED',
      message: 'Someone else changed this first, so nothing was saved.',
      action: 'Refresh the page to see the latest details, then try again.',
      ...(error.currentVersion !== undefined ? { current: { version: error.currentVersion } } : {}),
      requestId,
    };
  if (error instanceof NotFoundError)
    return { code: 'NOT_FOUND', message: "We couldn't find what you asked for.", requestId };
  if (error instanceof QuantityError)
    return { code: 'VALIDATION_FAILED', message: error.message, requestId };

  const pg = dbErrorCode(error);
  if (pg === PG_UNIQUE_VIOLATION) {
    const known = DUPLICATE_MESSAGES[dbConstraint(error) ?? ''];
    return {
      code: 'DUPLICATE',
      message: known?.[0] ?? 'This already exists.',
      ...(known ? { action: known[1] } : {}),
      requestId,
    };
  }
  const text = messageOf(error);
  // Database guards that mean "someone else already did this" (first action wins).
  if (pg === PG_RESTRICT_VIOLATION && /ALREADY_RECEIVED|AUDIT_SUBMITTED/.test(text))
    return {
      code: 'ITEM_CHANGED',
      message: 'This was already done by someone else, so nothing was saved.',
      action: 'Refresh the page to see the latest details.',
      requestId,
    };
  if (pg === PG_CHECK_VIOLATION && /VERSION_NOT_ADVANCED/.test(text))
    return {
      code: 'ITEM_CHANGED',
      message: 'Someone else changed this first, so nothing was saved.',
      action: 'Refresh the page and try again.',
      requestId,
    };
  if (pg === PG_FOREIGN_KEY_VIOLATION)
    return { code: 'NOT_FOUND', message: 'Something this refers to no longer exists.', requestId };
  // Any other database guard (QUANTITY_NOT_CONSERVED, WRONG_HOLDER, APPEND_ONLY …) is a server defect:
  // the transaction has rolled back, so nothing was saved.
  return {
    code: 'INTERNAL',
    message: 'Something went wrong on our side. Nothing was saved.',
    action: 'Try again. If it keeps happening, tell the Central Manager.',
    requestId,
  };
}

/**
 * What may be written to logs about an unexpected error (security audit S7): its type, the PostgreSQL code and
 * constraint, and our own stable tag (e.g. QUANTITY_NOT_CONSERVED). Never the message: database driver errors
 * embed the query parameters (emails, names, password hashes).
 */
export function safeErrorDetail(error: unknown): Record<string, string> {
  const detail: Record<string, string> = {
    type: error instanceof Error ? error.name : typeof error,
  };
  const code = dbErrorCode(error);
  if (code) detail.pgCode = code;
  const constraint = dbConstraint(error);
  if (constraint) detail.constraint = constraint;
  const tag = /\b([A-Z][A-Z_]{4,}):/.exec(messageOf(error))?.[1];
  if (tag) detail.tag = tag;
  return detail;
}

export const forbidden = (message = "You don't have permission to do this.") =>
  new ServiceError('FORBIDDEN', message);
export const notFound = (what: string) =>
  new ServiceError('NOT_FOUND', `We couldn't find ${what}.`);
