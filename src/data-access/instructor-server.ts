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
import type { AssignedLabRef } from '@/data-access/instructor/views';

/**
 * Server-side access guard for every /instructor page.
 * Role and assigned campuses come ONLY from the authenticated database session (D-014).
 */
export interface InstructorContext {
  user: SessionUser;
  ctx: AuthContext;
  deps: ServiceDeps;
  runtime: HttpRuntime;
  assignedLabs: AssignedLabRef[];
  assignedLabIds: string[];
  today: string;
}

export const requireInstructor = cache(async (): Promise<InstructorContext> => {
  const runtime = await getHttpRuntime();
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const now = runtime.deps.clock ? runtime.deps.clock() : new Date();
  const access = await resolvePageAccess(
    runtime.deps.db,
    token,
    'INSTRUCTOR',
    now,
    runtime.config.session,
  );
  if (access.kind === 'sign-in') redirect('/sign-in');
  if (access.kind === 'change-password') redirect('/sign-in?reason=change-password');
  if (access.kind === 'wrong-role') redirect('/sign-in?reason=role');

  const { ctx, user } = access as { ctx: AuthContext; user: SessionUser };
  const scopedIds = ctx.labScope.kind === 'LABS' ? ctx.labScope.labIds : [];
  const allLabs = await labsRepository.list(runtime.deps.db);
  const assignedLabs: AssignedLabRef[] = allLabs
    .filter(
      (l) =>
        scopedIds.includes(l.id) && l.instructorId === user.id && l.lifecycle !== 'DEACTIVATED',
    )
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((l) => ({
      id: l.id,
      name: l.name,
      collegeName: l.collegeName,
      location: l.location,
      lifecycle: l.lifecycle,
    }));

  if (!assignedLabs.length) redirect('/sign-in?reason=no-lab');

  return {
    user,
    ctx,
    deps: runtime.deps,
    runtime,
    assignedLabs,
    assignedLabIds: assignedLabs.map((l) => l.id),
    today: istDay(now),
  };
});
