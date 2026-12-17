import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { AuthContext, SessionUser } from '@/contracts';
import { SESSION_COOKIE_NAME } from '@/contracts/api/common';
import { istDay } from '@/domain/time';
import { resolvePageAccess, type PageAccess } from '@/server/auth/page-guard';
import { getHttpRuntime } from '@/server/http/runtime';
import { createServiceDataSource } from '@/data-access/service-source';
import type { CentralManagerDataSource } from '@/data-access/types';

/**
 * Server-side data access for Central Manager pages (integration phase, 2026-12-02).
 *
 * Reads go to the application services with the signed-in account's AuthContext — the same services and
 * checks as `/api/v1` (SYSTEM_ARCHITECTURE §3). There is NO mock fallback: if the database or configuration is
 * missing, pages fail loudly. Mock fixtures remain only for tests and the development seed (decision 2026-12-02).
 */

/** Session check, once per request (React cache). */
export const getPageAccess = cache(async (): Promise<PageAccess> => {
  const runtime = await getHttpRuntime();
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const now = runtime.deps.clock ? runtime.deps.clock() : new Date();
  return resolvePageAccess(runtime.deps.db, token, 'CENTRAL_MANAGER', now, runtime.config.session);
});

/** The signed-in person (any role), or null. */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const access = await getPageAccess();
  return access.kind === 'sign-in' ? null : access.user;
}

/**
 * Page guard for every /cm route (AUTHENTICATION.md §4): no session → sign-in; temporary password → change it
 * first; another role → refused. Role and lab come only from the database session.
 */
export async function requireCentralManager(): Promise<SessionUser> {
  return (await requireCentralManagerContext()).user;
}

export async function requireCentralManagerContext(): Promise<{
  user: SessionUser;
  ctx: AuthContext;
}> {
  const access = await getPageAccess();
  if (access.kind === 'sign-in') redirect('/sign-in');
  if (access.kind === 'change-password') redirect('/sign-in?reason=change-password');
  if (access.kind === 'wrong-role') redirect('/sign-in?reason=role');
  return access as { user: SessionUser; ctx: AuthContext };
}

/** The data source for Central Manager pages. Every read re-checks the session (pages render in parallel). */
export function getDataSource(): CentralManagerDataSource {
  return createServiceDataSource(
    async () => {
      const [{ ctx }, runtime] = await Promise.all([
        requireCentralManagerContext(),
        getHttpRuntime(),
      ]);
      return { ctx, runtime };
    },
    () => istDay(new Date()),
  );
}
