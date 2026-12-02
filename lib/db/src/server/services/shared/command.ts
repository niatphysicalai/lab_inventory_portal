/**
 * The one way a command runs (docs/backend/TRANSACTION_RULES.md):
 *   authorize (by the caller, before) → BEGIN → claim idempotency key → work (locks, versions, domain rules,
 *   writes, history, alerts) → store the response → COMMIT.
 * Any error rolls back everything, including the idempotency claim, so a retry runs again cleanly.
 * Deferred database checks (quantity conservation) run at COMMIT; a failure there also rolls back.
 */
import { createHash } from 'node:crypto';
import type { AuthContext } from '@/contracts/auth/context';
import { idempotencyRepository } from '@/server/repositories';
import type { DbExecutor } from '@/server/repositories/types';
import { nowOf, type ServiceDeps } from '@/server/services/shared/context';
import {
  ServiceError,
  safeErrorDetail,
  toApiError,
  type ApiErrorBody,
} from '@/server/services/shared/errors';

export type CommandResult<T> =
  { ok: true; data: T; replayed: boolean } | { ok: false; error: ApiErrorBody };

export interface CommandSpec {
  /** Stable command name; part of the request fingerprint. */
  name: string;
  /** Client-generated `Idempotency-Key` (D-013). */
  idempotencyKey: string;
  /** The validated input; same key + different input → IDEMPOTENCY_KEY_REUSED. */
  input: unknown;
  /** Authorization, run BEFORE the transaction opens (permission and lab scope from the AuthContext only). */
  guard?: () => void;
  /**
   * What is stored for replay. Use it to keep secrets (e.g. a one-time temporary password) out of the
   * idempotency table: a replay then returns the redacted response.
   */
  redactForReplay?: (data: unknown) => unknown;
}

function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object' && !(value instanceof Date))
    return Object.fromEntries(
      Object.keys(value as object)
        .sort()
        .map((k) => [k, stable((value as Record<string, unknown>)[k])]),
    );
  return value;
}

export function requestHash(name: string, input: unknown): string {
  return createHash('sha256')
    .update(`${name}\n${JSON.stringify(stable(input ?? null))}`)
    .digest('hex');
}

/** Results are stored for replay as JSON, so both first and replayed responses are the same plain JSON. */
const toJson = <T>(value: T): T =>
  value === undefined ? value : JSON.parse(JSON.stringify(value));

export async function runCommand<T>(
  deps: ServiceDeps,
  ctx: AuthContext,
  spec: CommandSpec,
  work: (tx: DbExecutor, now: Date) => Promise<T>,
): Promise<CommandResult<T>> {
  const key = spec.idempotencyKey?.trim();
  if (!key || key.length > 200)
    return {
      ok: false,
      error: {
        code: 'BAD_REQUEST',
        message: 'This request is missing its Idempotency-Key.',
        requestId: ctx.requestId,
      },
    };
  const hash = requestHash(spec.name, spec.input);
  try {
    spec.guard?.();
    const outcome = await deps.db.transaction(async (tx) => {
      const claim = await idempotencyRepository.claim(tx, ctx.userId, key, hash);
      if (claim.kind === 'REPLAY') return { data: claim.body as T, replayed: true };
      if (claim.kind === 'MISMATCH')
        throw new ServiceError(
          'IDEMPOTENCY_KEY_REUSED',
          'This request key was already used for a different request.',
          { action: 'Reload the page and try again.' },
        );
      if (claim.kind === 'IN_PROGRESS')
        throw new ServiceError('ITEM_CHANGED', 'This request is already being processed.', {
          action: 'Wait a moment, then refresh the page.',
        });
      const data = toJson(await work(tx, nowOf(deps)));
      const stored = spec.redactForReplay ? spec.redactForReplay(data) : data;
      await idempotencyRepository.complete(tx, ctx.userId, key, 200, stored ?? null);
      return { data, replayed: false };
    });
    if (outcome.replayed)
      deps.log?.({
        level: 'info',
        event: `${spec.name}.replayed`,
        requestId: ctx.requestId,
        userId: ctx.userId,
      });
    return { ok: true, ...outcome };
  } catch (error) {
    const body = toApiError(error, ctx.requestId);
    if (body.code === 'INTERNAL')
      deps.log?.({
        level: 'error',
        event: `${spec.name}.failed`,
        requestId: ctx.requestId,
        userId: ctx.userId,
        detail: safeErrorDetail(error),
      });
    return { ok: false, error: body };
  }
}
