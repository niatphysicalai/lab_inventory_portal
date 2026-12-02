/**
 * Domain rule violations. Pure: no I/O. Codes are a subset of the API error codes
 * (src/contracts/api/common.ts ERROR_CODES) so the HTTP layer maps them 1:1.
 */
export type DomainErrorCode =
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'TRANSITION_NOT_ALLOWED'
  | 'LAB_NOT_ACTIVE'
  | 'LAB_NOT_CLOSING'
  | 'ITEM_WITH_STUDENT'
  | 'DEACTIVATION_BLOCKED'
  | 'VALIDATION_FAILED'
  | 'PHOTO_REQUIRED'
  | 'NOTE_REQUIRED'
  | 'DUPLICATE';

export interface RowError {
  row: number;
  column?: string;
  message: string;
}

export interface FieldError {
  path: string;
  message: string;
}

export class DomainError extends Error {
  constructor(
    readonly code: DomainErrorCode,
    /** Plain language: what is wrong (PRD §7). */
    message: string,
    /** Plain language: what to do next. */
    readonly action?: string,
    readonly details?: { rowErrors?: RowError[]; fieldErrors?: FieldError[] },
  ) {
    super(message);
    this.name = 'DomainError';
  }
}

export const isDomainError = (e: unknown): e is DomainError => e instanceof DomainError;
