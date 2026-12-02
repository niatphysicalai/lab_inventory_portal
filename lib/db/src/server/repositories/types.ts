import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type * as schema from '@/server/db/schema';

export type Schema = typeof schema;

/**
 * Anything that can run queries: the database or an open transaction (PgTransaction extends PgDatabase).
 * Works for node-postgres (production) and PGlite (tests) alike.
 */
export type DbExecutor = PgDatabase<PgQueryResultHKT, Schema>;

/** Stale `expectedVersion` or a row already changed by someone else: the first action won (D-012). */
export class ConflictError extends Error {
  readonly code = 'ITEM_CHANGED';
  constructor(
    message: string,
    readonly currentVersion?: number,
  ) {
    super(message);
    this.name = 'ConflictError';
  }
}

export class NotFoundError extends Error {
  readonly code = 'NOT_FOUND';
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

/** A quantity that is not a positive whole number, or more than is available. */
export class QuantityError extends Error {
  readonly code = 'QUANTITY_INVALID';
  constructor(message: string) {
    super(message);
    this.name = 'QuantityError';
  }
}

/** PostgreSQL SQLSTATE of an error thrown through Drizzle (node-postgres or PGlite), if any. */
export function dbErrorCode(error: unknown): string | undefined {
  let e: unknown = error;
  for (let depth = 0; e && depth < 4; depth++) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return code;
    e = (e as { cause?: unknown }).cause;
  }
  return undefined;
}

/** Name of the violated constraint (unique index / check), when PostgreSQL reports one. */
export function dbConstraint(error: unknown): string | undefined {
  let e: unknown = error;
  for (let depth = 0; e && depth < 4; depth++) {
    const c = (e as { constraint?: unknown }).constraint;
    if (typeof c === 'string') return c;
    e = (e as { cause?: unknown }).cause;
  }
  return undefined;
}

export const PG_UNIQUE_VIOLATION = '23505';
export const PG_CHECK_VIOLATION = '23514';
export const PG_RESTRICT_VIOLATION = '23001';
export const PG_FOREIGN_KEY_VIOLATION = '23503';
