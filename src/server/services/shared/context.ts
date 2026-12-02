/**
 * What every service needs: a database handle, a clock and a logger. Passed in (never imported globally),
 * so tests run services against PGlite with a fixed clock, and production passes `getDb()`.
 */
import type { AuthContext } from '@/contracts/auth/context';
import type { Permission } from '@/contracts/auth/permissions';
import { inLabScope, type Actor } from '@/domain/inventory/transitions';
import { forbidden, notFound } from '@/server/services/shared/errors';
import type { DbExecutor } from '@/server/repositories/types';

export interface ServiceLogEvent {
  level: 'info' | 'error';
  event: string;
  requestId: string;
  userId?: string;
  detail?: Record<string, unknown>;
}

export interface ServiceDeps {
  db: DbExecutor;
  clock?: () => Date;
  /** Structured log sink. No personal data is passed to it (SYSTEM_ARCHITECTURE §9). */
  log?: (event: ServiceLogEvent) => void;
}

export const nowOf = (deps: ServiceDeps) => (deps.clock ? deps.clock() : new Date());

/** The actor for the state machine, built only from the authenticated context (D-014). */
export function actorOf(ctx: AuthContext): Actor {
  const scope = ctx.labScope;
  return {
    userId: ctx.userId,
    role: ctx.role,
    labIds:
      scope.kind === 'ALL'
        ? 'ALL'
        : scope.kind === 'LABS'
          ? scope.labIds
          : scope.labId && scope.labActive
            ? [scope.labId]
            : [],
  };
}

/** Permission check. Hiding a menu is not access control: every service call runs this. */
export function requirePermission(ctx: AuthContext, permission: Permission) {
  if (!ctx.permissions.has(permission)) throw forbidden();
}

/** Lab-scope check. Out-of-scope labs answer "not found" so other labs can't be probed (D-014). */
export function requireLabScope(
  ctx: AuthContext,
  labId: string | null | undefined,
  what = 'this lab',
) {
  if (!inLabScope(actorOf(ctx), labId)) throw notFound(what);
}
