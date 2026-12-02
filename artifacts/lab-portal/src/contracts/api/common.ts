/**
 * API envelope, errors, pagination, idempotency — 🔒 contract (docs/architecture/API_CONTRACTS.md §1, §4–7).
 */
import { z } from 'zod';
import { INVENTORY_STATUSES } from '@/contracts/domain/enums';

export const API_BASE_PATH = '/api/v1';
export const IDEMPOTENCY_HEADER = 'Idempotency-Key';
export const SESSION_COOKIE_NAME = 'lip_session';

export const Uuid = z.uuid();
export const IsoDate = z.iso.date();
export const IsoDateTime = z.iso.datetime();
/** Optimistic-concurrency token sent with every command on a versioned row. */
export const ExpectedVersion = z.number().int().min(1);

/* ---------- Errors ---------- */
export const ERROR_CODES = [
  'BAD_REQUEST',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'CSRF_REJECTED',
  'NOT_FOUND',
  'ITEM_CHANGED',
  'TRANSITION_NOT_ALLOWED',
  'DUPLICATE',
  'LAB_NOT_ACTIVE',
  'LAB_NOT_CLOSING',
  'ITEM_WITH_STUDENT',
  'DEACTIVATION_BLOCKED',
  'PAYLOAD_TOO_LARGE',
  'UNSUPPORTED_MEDIA_TYPE',
  'VALIDATION_FAILED',
  'PHOTO_REQUIRED',
  'NOTE_REQUIRED',
  'IDEMPOTENCY_KEY_REUSED',
  'RATE_LIMITED',
  'INTERNAL',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const ERROR_HTTP_STATUS: Readonly<Record<ErrorCode, number>> = {
  BAD_REQUEST: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  CSRF_REJECTED: 403,
  NOT_FOUND: 404,
  ITEM_CHANGED: 409,
  TRANSITION_NOT_ALLOWED: 409,
  DUPLICATE: 409,
  LAB_NOT_ACTIVE: 409,
  LAB_NOT_CLOSING: 409,
  ITEM_WITH_STUDENT: 409,
  DEACTIVATION_BLOCKED: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  VALIDATION_FAILED: 422,
  PHOTO_REQUIRED: 422,
  NOTE_REQUIRED: 422,
  IDEMPOTENCY_KEY_REUSED: 422,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.enum(ERROR_CODES),
    /** Plain language: what is wrong (PRD §7). */
    message: z.string(),
    /** Plain language: what to do next. */
    action: z.string().optional(),
    fieldErrors: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
    rowErrors: z
      .array(
        z.object({ row: z.number().int(), column: z.string().optional(), message: z.string() }),
      )
      .optional(),
    current: z
      .object({ version: z.number().int(), status: z.enum(INVENTORY_STATUSES).optional() })
      .optional(),
    requestId: z.string(),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

/* ---------- Success envelope ---------- */
export interface ApiData<T> {
  data: T;
}

/* ---------- Pagination & search ---------- */
export const ListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  q: z.string().trim().max(100).optional(),
  sort: z.string().max(50).optional(),
});
export type ListQuery = z.infer<typeof ListQuery>;

export interface Page {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
export interface ApiList<T> {
  data: T[];
  page: Page;
}

/** Short, trimmed, required note (decline / reject / flag). */
export const Note = z.string().trim().min(1).max(500);
