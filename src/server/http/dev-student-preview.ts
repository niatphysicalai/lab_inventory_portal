import { z } from 'zod';
import {
  findDemoStudentPreviewAccount,
  isDemoStudentPreviewEnabled,
} from '@/server/auth/dev-student-preview';
import { createSession, destroySession } from '@/server/auth/session';
import { api, clearSessionCookie, jsonResponse, sessionCookie } from '@/server/http/handler';
import { ServiceError } from '@/server/services/shared/errors';

const StartPreviewRequest = z.object({ studentId: z.string().uuid() }).strict();
const data = (value: unknown) => ({ data: value });

function assertPreviewEnabled() {
  if (!isDemoStudentPreviewEnabled())
    throw new ServiceError('NOT_FOUND', "We couldn't find this page.");
}

export const startStudentPreview = api({ auth: 'optional', body: 'json' }, async (r) => {
  assertPreviewEnabled();
  if (r.session && (r.ctx.role !== 'CENTRAL_MANAGER' || !r.sessionToken))
    throw new ServiceError(
      'FORBIDDEN',
      'Sign out or use a Central Manager account to open the demo preview.',
    );

  const parsed = StartPreviewRequest.safeParse(r.body);
  if (!parsed.success)
    throw new ServiceError('VALIDATION_FAILED', 'Choose one of the listed demo students.');

  const student = await findDemoStudentPreviewAccount(r.runtime.deps.db, parsed.data.studentId);
  if (!student) throw new ServiceError('NOT_FOUND', "We couldn't find that demo student.");

  const session = await r.runtime.deps.db.transaction(async (tx) => {
    const previewSession = await createSession(
      tx,
      student.id,
      r.now,
      r.runtime.config.session,
      r.request.headers.get('user-agent'),
    );
    // Replace an authenticated CM session in this browser; no staff session token is retained.
    if (r.sessionToken) await destroySession(tx, r.sessionToken);
    return previewSession;
  });

  return jsonResponse(200, data({ destination: '/student' }), r.requestId, {
    'Set-Cookie': sessionCookie(session.token, r.runtime.config),
  });
});

export const endStudentPreview = api({ body: 'none' }, async (r) => {
  assertPreviewEnabled();
  if (r.ctx.role !== 'STUDENT' || !r.sessionToken)
    throw new ServiceError('NOT_FOUND', "We couldn't find this preview session.");

  const student = await findDemoStudentPreviewAccount(r.runtime.deps.db, r.ctx.userId);
  if (!student) throw new ServiceError('NOT_FOUND', "We couldn't find this preview session.");

  await destroySession(r.runtime.deps.db, r.sessionToken);
  return jsonResponse(204, null, r.requestId, {
    'Set-Cookie': clearSessionCookie(r.runtime.config),
    'Cache-Control': 'no-store',
  });
});
