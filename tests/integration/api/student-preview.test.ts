import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { labs, sessions, users } from '@/server/db/schema';
import {
  DEMO_CAMPUS_KEY,
  DEMO_CAMPUS_LABEL,
  DEMO_CAMPUS_NAME,
  DEMO_STUDENT_IDENTITIES,
} from '@/server/auth/dev-student-preview';
import * as startPreview from '@/app/api/dev/student-preview/route';
import * as endPreview from '@/app/api/dev/student-preview/exit/route';
import * as sessionRoute from '@/app/api/v1/auth/session/route';
import { call, cookieFrom, json, setupApi, type ApiEnv } from './api-helpers';

vi.mock('server-only', () => ({}));
// Like the other API suites: a fresh PGlite database per test is slow to start on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

let env: ApiEnv;
let demoStudentId: string;

beforeEach(async () => {
  vi.stubEnv('NODE_ENV', 'test');
  vi.stubEnv('REPLIT_DEPLOYMENT', '');
  vi.stubEnv('ENABLE_DEMO_STUDENT_PREVIEW', '1');
  env = await setupApi();

  await env.db.insert(labs).values({
    name: DEMO_CAMPUS_NAME,
    location: DEMO_CAMPUS_LABEL,
    collegeKey: DEMO_CAMPUS_KEY,
    collegeName: DEMO_CAMPUS_LABEL,
  });
  const identity = DEMO_STUDENT_IDENTITIES[0];
  const [student] = await env.db
    .insert(users)
    .values({
      role: 'STUDENT',
      name: identity.name,
      email: identity.email,
      ssoSubject: identity.ssoSubject,
      studentId: identity.name,
      collegeId: DEMO_CAMPUS_KEY,
      collegeName: DEMO_CAMPUS_LABEL,
    })
    .returning({ id: users.id });
  demoStudentId = student!.id;
}, 60_000);

afterEach(async () => {
  await env?.close();
  vi.unstubAllEnvs();
}, 60_000);

describe('development-only student preview', () => {
  it('allows public demo access only for designated accounts and preserves the CM preview path', async () => {
    const anonymous = await call(startPreview.POST, {
      method: 'POST',
      body: { studentId: demoStudentId },
    });
    expect(anonymous.status).toBe(200);
    const anonymousPreviewCookie = cookieFrom(anonymous);
    const anonymousPreviewUser = await json<{
      data: { user: { role: string; email: string } };
    }>(await call(sessionRoute.GET, { cookie: anonymousPreviewCookie }));
    expect(anonymousPreviewUser.data.user).toMatchObject({
      role: 'STUDENT',
      email: DEMO_STUDENT_IDENTITIES[0].email,
    });
    const anonymousPreviewEnded = await call(endPreview.POST, {
      method: 'POST',
      cookie: anonymousPreviewCookie,
    });
    expect(anonymousPreviewEnded.status).toBe(204);

    const instructor = await env.signIn('N-INS');
    const wrongRole = await call(startPreview.POST, {
      method: 'POST',
      cookie: instructor,
      body: { studentId: demoStudentId },
    });
    expect(wrongRole.status).toBe(403);

    const cm = await env.signIn('0');
    const invalid = await call(startPreview.POST, {
      method: 'POST',
      cookie: cm,
      body: { studentId: env.people.student.id },
    });
    expect(invalid.status).toBe(404);

    const started = await call(startPreview.POST, {
      method: 'POST',
      cookie: cm,
      body: { studentId: demoStudentId },
    });
    expect(started.status).toBe(200);
    const studentCookie = cookieFrom(started);
    expect(studentCookie).toMatch(/^lip_session=[A-Za-z0-9_-]{43}$/);

    const current = await json<{ data: { user: { role: string; email: string } } }>(
      await call(sessionRoute.GET, { cookie: studentCookie }),
    );
    expect(current.data.user).toMatchObject({
      role: 'STUDENT',
      email: DEMO_STUDENT_IDENTITIES[0].email,
    });
    expect((await call(sessionRoute.GET, { cookie: cm })).status).toBe(401);

    const ended = await call(endPreview.POST, { method: 'POST', cookie: studentCookie });
    expect(ended.status).toBe(204);
    expect(ended.headers.get('set-cookie')).toContain('Max-Age=0');
    expect((await call(sessionRoute.GET, { cookie: studentCookie })).status).toBe(401);
    expect(
      await env.db.select().from(sessions).where(eq(sessions.userId, demoStudentId)),
    ).toHaveLength(0);
  });

  it('retains CSRF protection and stays unavailable when disabled or deployed', async () => {
    const cm = await env.signIn('0');
    const crossSite = await call(startPreview.POST, {
      method: 'POST',
      cookie: cm,
      origin: 'https://evil.example',
      body: { studentId: demoStudentId },
    });
    expect(crossSite.status).toBe(403);
    expect((await json(crossSite)).error.code).toBe('CSRF_REJECTED');

    vi.stubEnv('ENABLE_DEMO_STUDENT_PREVIEW', '');
    const disabled = await call(startPreview.POST, {
      method: 'POST',
      cookie: cm,
      body: { studentId: demoStudentId },
    });
    expect(disabled.status).toBe(404);

    vi.stubEnv('ENABLE_DEMO_STUDENT_PREVIEW', '1');
    vi.stubEnv('REPLIT_DEPLOYMENT', '1');
    const deployed = await call(startPreview.POST, {
      method: 'POST',
      cookie: cm,
      body: { studentId: demoStudentId },
    });
    expect(deployed.status).toBe(404);

    vi.stubEnv('REPLIT_DEPLOYMENT', '');
    vi.stubEnv('NODE_ENV', 'production');
    const production = await call(startPreview.POST, {
      method: 'POST',
      cookie: cm,
      body: { studentId: demoStudentId },
    });
    expect(production.status).toBe(404);
  });
});
