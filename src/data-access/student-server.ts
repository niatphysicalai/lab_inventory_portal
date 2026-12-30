import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { AuthContext, SessionUser } from '@/contracts';
import { SESSION_COOKIE_NAME } from '@/contracts/api/common';
import { istDay } from '@/domain/time';
import { resolvePageAccess } from '@/server/auth/page-guard';
import { getHttpRuntime, type HttpRuntime } from '@/server/http/runtime';
import { labsRepository, usersRepository } from '@/server/repositories';
import type { ServiceDeps } from '@/server/services/shared/context';
import type { StudentLabContext } from '@/data-access/student/views';

/**
 * Server-side access guard for every /student page.
 * Identity and campus mapping come ONLY from the authenticated database session (NxtWave SSO contract).
 * Students whose college has no lab (or a deactivated lab) can still view Profile & historical My items,
 * while Stock and Request show clear plain-language unavailable states.
 */
export interface StudentContext {
  user: SessionUser;
  profile: {
    name: string;
    email: string | null;
    phone: string | null;
    studentId: string | null;
    collegeId: string | null;
    collegeName: string | null;
  };
  ctx: AuthContext;
  deps: ServiceDeps;
  runtime: HttpRuntime;
  lab: StudentLabContext | null;
  labActive: boolean;
  today: string;
}

export const requireStudent = cache(async (): Promise<StudentContext> => {
  const runtime = await getHttpRuntime();
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const now = runtime.deps.clock ? runtime.deps.clock() : new Date();
  const access = await resolvePageAccess(
    runtime.deps.db,
    token,
    'STUDENT',
    now,
    runtime.config.session,
  );
  if (access.kind === 'sign-in') redirect('/sign-in');
  if (access.kind === 'change-password') redirect('/sign-in?reason=change-password');
  if (access.kind === 'wrong-role') redirect('/sign-in?reason=role');

  const { ctx, user } = access as { ctx: AuthContext; user: SessionUser };
  const row = await usersRepository.findById(runtime.deps.db, user.id);
  if (!row || row.role !== 'STUDENT' || row.status !== 'ACTIVE') redirect('/sign-in');

  const scope = ctx.labScope;
  const labId = scope.kind === 'STUDENT_LAB' ? scope.labId : null;
  const labRow = labId ? await labsRepository.findById(runtime.deps.db, labId) : undefined;
  const lab: StudentLabContext | null = labRow
    ? {
        id: labRow.id,
        name: labRow.name,
        collegeName: labRow.collegeName,
        location: labRow.location,
        lifecycle: labRow.lifecycle,
      }
    : null;

  return {
    user,
    profile: {
      name: row.name,
      email: row.email,
      phone: row.phone ?? null,
      studentId: row.niatId ?? row.studentId,
      collegeId: row.collegeId,
      collegeName: row.collegeName,
    },
    ctx,
    deps: runtime.deps,
    runtime,
    lab,
    labActive: Boolean(lab && lab.lifecycle === 'ACTIVE'),
    today: istDay(now),
  };
});
