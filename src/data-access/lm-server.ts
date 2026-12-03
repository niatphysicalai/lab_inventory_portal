import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { AuthContext, SessionUser } from '@/contracts';
import { SESSION_COOKIE_NAME } from '@/contracts/api/common';
import { istDay } from '@/domain/time';
import { resolvePageAccess } from '@/server/auth/page-guard';
import { getHttpRuntime, type HttpRuntime } from '@/server/http/runtime';
import { labsRepository } from '@/server/repositories';
import type { ServiceDeps } from '@/server/services/shared/context';

/**
 * Server-side access for Lab Manager pages (D-030). SHARED CONTRACT for every /lm page and lm data module.
 *
 * - Role and campus come ONLY from the database session (D-014): a Lab Manager can never pick a campus.
 * - No session → sign-in; temporary password → change it; another role → refused.
 * - A Lab Manager with no assigned lab (or a Deactivated lab) is sent to sign-in with reason=no-lab.
 * - Every read and command still re-checks permission and lab scope inside the services.
 */
export interface LabManagerContext {
  user: SessionUser;
  ctx: AuthContext;
  deps: ServiceDeps;
  runtime: HttpRuntime;
  lab: {
    id: string;
    name: string;
    lifecycle: 'ACTIVE' | 'CLOSING' | 'DEACTIVATED';
    collegeName: string;
    location: string;
  };
  /** Today in the app timezone (Asia/Kolkata) as YYYY-MM-DD. */
  today: string;
}

export const requireLabManager = cache(async (): Promise<LabManagerContext> => {
  const runtime = await getHttpRuntime();
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const now = runtime.deps.clock ? runtime.deps.clock() : new Date();
  const access = await resolvePageAccess(
    runtime.deps.db,
    token,
    'LAB_ASSOCIATE',
    now,
    runtime.config.session,
  );
  if (access.kind === 'sign-in') redirect('/sign-in');
  if (access.kind === 'change-password') redirect('/sign-in?reason=change-password');
  if (access.kind === 'wrong-role') redirect('/sign-in?reason=role');
  const { ctx, user } = access as { ctx: AuthContext; user: SessionUser };
  const scope = ctx.labScope;
  const labId = scope.kind === 'LABS' ? (scope.labIds[0] ?? null) : null;
  const row = labId ? await labsRepository.findById(runtime.deps.db, labId) : undefined;
  if (!row || row.lifecycle === 'DEACTIVATED' || row.labAssociateId !== user.id)
    redirect('/sign-in?reason=no-lab');
  return {
    user,
    ctx,
    deps: runtime.deps,
    runtime,
    lab: {
      id: row.id,
      name: row.name,
      lifecycle: row.lifecycle,
      collegeName: row.collegeName,
      location: row.location,
    },
    today: istDay(now),
  };
});
