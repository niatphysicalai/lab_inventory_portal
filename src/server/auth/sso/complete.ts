/**
 * Shared finish step for any future SSO provider: create or refresh the student from verified claims, then
 * issue the normal database session. Not reachable over HTTP until a real provider exists (TD-01).
 */
import { usersRepository, type DbExecutor } from '@/server/repositories';
import { createSession, sessionUser, type SessionPolicy } from '@/server/auth/session';
import type { SsoIdentity } from '@/server/auth/sso/types';

export async function completeStudentSignIn(
  db: DbExecutor,
  identity: SsoIdentity,
  meta: { now: Date; policy: SessionPolicy; userAgent?: string | null },
) {
  return db.transaction(async (tx) => {
    const student = await usersRepository.upsertStudentFromSso(tx, identity);
    if (student.status !== 'ACTIVE') return null; // deactivated students can't sign in (FR-01)
    const session = await createSession(tx, student.id, meta.now, meta.policy, meta.userAgent);
    return { user: sessionUser(student), token: session.token, expiresAt: session.expiresAt };
  });
}
