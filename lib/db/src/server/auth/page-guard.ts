/**
 * Page protection (AUTHENTICATION.md §4). Server Components call `requirePageRole('CENTRAL_MANAGER')` from
 * their route-group layout: no session → /sign-in; temporary password → /sign-in?reason=change-password;
 * another role → /sign-in?reason=role (PRD §12 C-13: a direct link to another role's screen is refused).
 *
 * Product-owner decision 2026-12-02: built and tested now; the /cm pages switch from the mock guard
 * (src/data-access/server.ts `requireCentralManager`) to this one in the frontend-integration phase.
 */
import type { AuthContext, SessionUser } from '@/contracts/auth/context';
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

