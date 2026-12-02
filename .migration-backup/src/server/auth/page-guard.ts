/**
 * Page protection (AUTHENTICATION.md §4). Server Components call `requirePageRole('CENTRAL_MANAGER')` from
 * their route-group layout: no session → /sign-in; temporary password → /sign-in?reason=change-password;
 * another role → /sign-in?reason=role (PRD §12 C-13: a direct link to another role's screen is refused).
 *
 * Product-owner decision 2026-12-02: built and tested now; the /cm pages switch from the mock guard
 * (src/data-access/server.ts `requireCentralManager`) to this one in the frontend-integration phase.
 */
import type { AuthContext, SessionUser } from '@/contracts/auth/context';
import { SESSION_COOKIE_NAME } from '@/contracts/api/common';
import type { Role } from '@/contracts/domain/enums';
import type { DbExecutor } from '@/server/repositories';
import {
  buildAuthContext,
  resolveSession,
  sessionUser,
  type SessionPolicy,
} from '@/server/auth/session';

export type PageAccess =
  | { kind: 'allowed'; ctx: AuthContext; user: SessionUser }
  | { kind: 'sign-in' }
  | { kind: 'change-password'; user: SessionUser }
  | { kind: 'wrong-role'; user: SessionUser };

/** Pure decision, testable without Next.js. */
export async function resolvePageAccess(
  db: DbExecutor,
  token: string | null | undefined,
  role: Role,
  now: Date,
  policy: SessionPolicy,
): Promise<PageAccess> {
  const session = await resolveSession(db, token, now, policy);
  if (!session) return { kind: 'sign-in' };
  const user = sessionUser(session.user);
  if (session.user.mustChangePassword) return { kind: 'change-password', user };
  if (session.user.role !== role) return { kind: 'wrong-role', user };
  return { kind: 'allowed', ctx: await buildAuthContext(db, session.user, session.idHash), user };
}

/** For layouts and pages. Redirects instead of rendering anything the person may not see. */
export async function requirePageRole(role: Role): Promise<AuthContext> {
  const [{ cookies }, { redirect }, { getHttpRuntime }] = await Promise.all([
    import('next/headers'),
    import('next/navigation'),
    import('@/server/http/runtime'),
  ]);
  const runtime = await getHttpRuntime();
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const access = await resolvePageAccess(
    runtime.deps.db,
    token,
    role,
    runtime.deps.clock ? runtime.deps.clock() : new Date(),
    runtime.config.session,
  );
  if (access.kind === 'sign-in') redirect('/sign-in');
  if (access.kind === 'change-password') redirect('/sign-in?reason=change-password');
  if (access.kind === 'wrong-role') redirect('/sign-in?reason=role');
  return (access as { kind: 'allowed'; ctx: AuthContext }).ctx;
}
