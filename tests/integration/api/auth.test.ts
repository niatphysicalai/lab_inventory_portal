import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { sessions, users } from '@/server/db/schema';
import { bootstrapCentralManager } from '@/server/auth/bootstrap-cm';
import { SIGN_IN_FAILED } from '@/server/auth/sign-in';
import * as signIn from '@/app/api/v1/auth/sign-in/route';
import * as signOut from '@/app/api/v1/auth/sign-out/route';
import * as session from '@/app/api/v1/auth/session/route';
import * as changePassword from '@/app/api/v1/auth/change-password/route';
import * as home from '@/app/api/v1/home/route';
import * as staff from '@/app/api/v1/staff/route';
import * as staffReset from '@/app/api/v1/staff/[id]/reset-password/route';
import * as staffDeactivate from '@/app/api/v1/staff/[id]/deactivate/route';
import { hashPassword } from '@/server/auth/password';
import { resolvePageAccess } from '@/server/auth/page-guard';
import { NOW, PASSWORD, call, cookieFrom, json, setupApi, type ApiEnv } from './api-helpers';

vi.setConfig({ testTimeout: 30_000 });
let env: ApiEnv;
beforeEach(async () => {
  env = await setupApi();
}, 60_000);
afterEach(async () => {
  await env.close();
}, 60_000);

const signInBody = (email: string, password = PASSWORD) => ({
  method: 'POST',
  body: { email, password },
});

describe('staff sign-in, sessions and sign-out (FR-01)', () => {
  it('signs in, sets a secure session cookie, and stores only the token hash', async () => {
    const res = await call(signIn.POST, signInBody('CM@Example.org'));
    expect(res.status).toBe(200);
    const body = await json<{
      data: { user: { role: string; email: string }; mustChangePassword: boolean };
    }>(res);
    expect(body.data.user).toMatchObject({ role: 'CENTRAL_MANAGER', email: 'cm@example.org' });
    const setCookie = res.headers.get('set-cookie')!;
    expect(setCookie).toMatch(
      /^lip_session=[A-Za-z0-9_-]{43}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=604800$/,
    );
    const token = cookieFrom(res).split('=')[1]!;
    const [row] = await env.db.select().from(sessions);
    expect(row!.id).toMatch(/^[0-9a-f]{64}$/);
    expect(row!.id).not.toBe(token);
    expect(JSON.stringify(body)).not.toContain(token); // token only in the cookie
  });

  it('refuses wrong passwords, unknown emails and deactivated accounts with the same message', async () => {
    await env.db
      .update(users)
      .set({ status: 'DEACTIVATED', deactivatedAt: NOW, version: 3 })
      .where(eq(users.id, env.people.la2.id));
    for (const [email, password] of [
      ['cm@example.org', 'wrong password!'],
      ['nobody@example.org', PASSWORD],
      ['la.b@example.org', PASSWORD],
    ] as const) {
      const res = await call(signIn.POST, signInBody(email, password));
      expect(res.status).toBe(401);
      expect((await json(res)).error.message).toBe(SIGN_IN_FAILED);
      expect(res.headers.get('set-cookie')).toBeNull();
    }
  });

  it('throttles repeated failures (429) per email', async () => {
    for (let i = 0; i < 5; i++)
      expect(
        (await call(signIn.POST, signInBody('la.a@example.org', 'nope nope nope'))).status,
      ).toBe(401);
    const blocked = await call(signIn.POST, signInBody('la.a@example.org'));
    expect(blocked.status).toBe(429);
    expect((await json(blocked)).error.code).toBe('RATE_LIMITED');
    env.setNow(new Date(NOW.getTime() + 16 * 60 * 1000)); // window passed
    expect((await call(signIn.POST, signInBody('la.a@example.org'))).status).toBe(200);
  });

  it('returns the session, ends it on sign-out, and refuses requests without one (401)', async () => {
    const cookie = await env.signIn('cm@example.org');
    const s = await json<{ data: { user: { role: string }; labScope: { kind: string } } }>(
      await call(session.GET, { cookie }),
    );
    expect(s.data).toMatchObject({ user: { role: 'CENTRAL_MANAGER' }, labScope: { kind: 'ALL' } });
    const out = await call(signOut.POST, { method: 'POST', cookie });
    expect(out.status).toBe(204);
    expect(out.headers.get('set-cookie')).toContain('Max-Age=0');
    const after = await call(home.GET, { cookie });
    expect(after.status).toBe(401);
    expect((await json(after)).error.code).toBe('UNAUTHENTICATED');
    expect((await call(home.GET, {})).status).toBe(401);
    expect((await call(home.GET, { cookie: 'lip_session=forged-token' })).status).toBe(401);
  });

  it('expires idle sessions and caps them at the absolute limit', async () => {
    const cookie = await env.signIn('cm@example.org');
    env.setNow(new Date(NOW.getTime() + 11 * 3600_000));
    expect((await call(home.GET, { cookie })).status).toBe(200); // activity slides the idle window
    env.setNow(new Date(NOW.getTime() + 22 * 3600_000));
    expect((await call(home.GET, { cookie })).status).toBe(200);
    env.setNow(new Date(NOW.getTime() + 35 * 3600_000)); // 13 h idle
    const expired = await call(home.GET, { cookie });
    expect(expired.status).toBe(401);
    expect(expired.headers.get('set-cookie')).toContain('Max-Age=0');
  });

  it('deactivating a person ends their sessions on the next request', async () => {
    const cm = await env.signIn('cm@example.org');
    const la = await env.signIn('la.a@example.org');
    const res = await call(staffDeactivate.POST, {
      method: 'POST',
      cookie: cm,
      params: { id: env.people.la.id },
      body: { expectedVersion: 2 },
    });
    expect(res.status).toBe(200);
    expect((await call(session.GET, { cookie: la })).status).toBe(401);
  });

  it('refuses cross-site and origin-less state-changing requests (CSRF)', async () => {
    const cookie = await env.signIn('cm@example.org');
    const evil = await call(staff.POST, {
      method: 'POST',
      cookie,
      origin: 'https://evil.example',
      body: { name: 'X', email: 'x@example.org', role: 'INSTRUCTOR' },
    });
    expect(evil.status).toBe(403);
    expect((await json(evil)).error.code).toBe('CSRF_REJECTED');
    expect(
      (await call(signIn.POST, { ...signInBody('cm@example.org'), origin: null })).status,
    ).toBe(403);
  });
});

describe('student email + password sign-in (replaces NxtWave SSO for now)', () => {
  it('signs a student in with the initial password, forces a change, then accepts the new one', async () => {
    const initial = 'nxtwave';
    await env.db
      .update(users)
      .set({
        email: 'student.one@example.org',
        passwordHash: await hashPassword(initial),
        mustChangePassword: true,
        version: env.people.student.version + 1,
      })
      .where(eq(users.id, env.people.student.id));
    const res = await call(signIn.POST, signInBody('Student.One@Example.org', initial));
    expect(res.status).toBe(200);
    const body = await json<{ data: { user: { role: string }; mustChangePassword: boolean } }>(res);
    expect(body.data).toMatchObject({ user: { role: 'STUDENT' }, mustChangePassword: true });
    const cookie = cookieFrom(res);
    const short = await call(changePassword.POST, {
      method: 'POST',
      cookie,
      body: { currentPassword: initial, newPassword: 'short' },
    });
    expect(short.status).toBe(422);
    const ok = await call(changePassword.POST, {
      method: 'POST',
      cookie,
      body: { currentPassword: initial, newPassword: 'mine-1234' },
    });
    expect(ok.status).toBe(204);
    expect((await call(signIn.POST, signInBody('student.one@example.org', initial))).status).toBe(
      401,
    );
    const again = await call(signIn.POST, signInBody('student.one@example.org', 'mine-1234'));
    expect(again.status).toBe(200);
    expect(
      (await json<{ data: { mustChangePassword: boolean } }>(again)).data.mustChangePassword,
    ).toBe(false);
  });

  it('refuses a deactivated student', async () => {
    await env.db
      .update(users)
      .set({
        email: 'gone@example.org',
        passwordHash: await hashPassword('nxtwave'),
        status: 'DEACTIVATED',
        deactivatedAt: NOW,
        version: env.people.student.version + 1,
      })
      .where(eq(users.id, env.people.student.id));
    expect((await call(signIn.POST, signInBody('gone@example.org', 'nxtwave'))).status).toBe(401);
  });
});

describe('first passwords and the first Central Manager (Q-17, Q-18 decisions)', () => {
  it('a created person gets a one-time password, must change it, and the password is never replayed', async () => {
    const cm = await env.signIn('cm@example.org');
    const key = crypto.randomUUID();
    const created = await call(staff.POST, {
      method: 'POST',
      cookie: cm,
      key,
      body: { name: 'Priya', email: 'priya@example.org', role: 'LAB_ASSOCIATE' },
    });
    expect(created.status).toBe(201);
    const { data } = await json<{ data: { staff: { id: string }; temporaryPassword: string } }>(
      created,
    );
    expect(data.temporaryPassword).toMatch(/^[A-Za-z0-9_-]{22}$/);
    const replay = await json<{ data: Record<string, unknown> }>(
      await call(staff.POST, {
        method: 'POST',
        cookie: cm,
        key,
        body: { name: 'Priya', email: 'priya@example.org', role: 'LAB_ASSOCIATE' },
      }),
    );
    expect(replay.data.temporaryPassword).toBeUndefined();
    expect(replay.data.temporaryPasswordShownOnce).toBe(true);

    // First sign-in: everything except session/change-password/sign-out is refused until the password changes.
    const priya = await env.signIn('priya@example.org', data.temporaryPassword);
    const s = await json<{ data: { mustChangePassword: boolean } }>(
      await call(session.GET, { cookie: priya }),
    );
    expect(s.data.mustChangePassword).toBe(true);
    const gated = await call(home.GET, { cookie: priya });
    expect(gated.status).toBe(403);
    const weak = await call(changePassword.POST, {
      method: 'POST',
      cookie: priya,
      body: { currentPassword: data.temporaryPassword, newPassword: 'short' },
    });
    expect(weak.status).toBe(422);
    const sameAsEmail = await call(changePassword.POST, {
      method: 'POST',
      cookie: priya,
      body: { currentPassword: data.temporaryPassword, newPassword: 'priya@example.org' },
    });
    expect(sameAsEmail.status).toBe(422);
    const changed = await call(changePassword.POST, {
      method: 'POST',
      cookie: priya,
      body: { currentPassword: data.temporaryPassword, newPassword: 'a much better passphrase' },
    });
    expect(changed.status).toBe(204);
    expect((await call(session.GET, { cookie: priya })).status).toBe(200); // current session kept
    expect(
      (await call(signIn.POST, signInBody('priya@example.org', data.temporaryPassword))).status,
    ).toBe(401);

    // Lab Associate's own Home is a later milestone: the CM Home is refused, not just hidden.
    expect((await call(home.GET, { cookie: priya })).status).toBe(403);
  });

  it('reset-password issues a new one-time password and ends the person’s sessions', async () => {
    const cm = await env.signIn('cm@example.org');
    const la = await env.signIn('la.a@example.org');
    const res = await call(staffReset.POST, {
      method: 'POST',
      cookie: cm,
      params: { id: env.people.la.id },
      body: {},
    });
    expect(res.status).toBe(200);
    const { data } = await json<{ data: { temporaryPassword: string } }>(res);
    expect((await call(session.GET, { cookie: la })).status).toBe(401);
    expect((await call(signIn.POST, signInBody('la.a@example.org'))).status).toBe(401);
    await env.signIn('la.a@example.org', data.temporaryPassword);
    const forbidden = await call(staffReset.POST, {
      method: 'POST',
      cookie: await env.signIn('la.b@example.org'),
      params: { id: env.people.la.id },
      body: {},
    });
    expect(forbidden.status).toBe(403);
  });

  it('the operator command creates the first CM once, with a forced password change', async () => {
    await expect(
      bootstrapCentralManager(env.db, { email: 'boss@example.org', name: 'Boss' }),
    ).rejects.toThrow(/already exists/);
    await env.db
      .update(users)
      .set({ status: 'DEACTIVATED', deactivatedAt: NOW, version: 3 })
      .where(eq(users.id, env.people.cm.id));
    const created = await bootstrapCentralManager(env.db, {
      email: 'Boss@Example.org',
      name: 'Boss',
    });
    expect(created.email).toBe('boss@example.org');
    const [row] = await env.db.select().from(users).where(eq(users.id, created.id));
    expect(row).toMatchObject({ role: 'CENTRAL_MANAGER', mustChangePassword: true });
    expect(row!.passwordHash).toMatch(/^\$argon2id\$/);
    expect(row!.passwordHash).not.toContain(created.temporaryPassword);
    const res = await call(signIn.POST, signInBody('boss@example.org', created.temporaryPassword));
    expect(
      (await json<{ data: { mustChangePassword: boolean } }>(res)).data.mustChangePassword,
    ).toBe(true);
  });
});

describe('page guard (built now, wired at frontend integration)', () => {
  it('sends people without a session to sign-in, refuses other roles, and allows the CM', async () => {
    const policy = env.runtime.config.session;
    expect((await resolvePageAccess(env.db, undefined, 'CENTRAL_MANAGER', NOW, policy)).kind).toBe(
      'sign-in',
    );
    const la = (await env.signIn('la.a@example.org')).split('=')[1];
    expect((await resolvePageAccess(env.db, la, 'CENTRAL_MANAGER', NOW, policy)).kind).toBe(
      'wrong-role',
    );
    const cm = (await env.signIn('cm@example.org')).split('=')[1];
    const ok = await resolvePageAccess(env.db, cm, 'CENTRAL_MANAGER', NOW, policy);
    expect(ok.kind).toBe('allowed');
  });
});
