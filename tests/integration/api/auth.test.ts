import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { sessions, users } from '@/server/db/schema';
import { bootstrapCentralManager } from '@/server/auth/bootstrap-cm';
import { SIGN_IN_FAILED } from '@/server/auth/sign-in';
import * as signIn from '@/app/api/v1/auth/sign-in/route';
import * as signOut from '@/app/api/v1/auth/sign-out/route';
import * as session from '@/app/api/v1/auth/session/route';
import * as changePassword from '@/app/api/v1/auth/change-password/route';
import * as skipPasswordChange from '@/app/api/v1/auth/skip-password-change/route';
import * as home from '@/app/api/v1/home/route';
import * as staff from '@/app/api/v1/staff/route';
import * as staffOne from '@/app/api/v1/staff/[id]/route';
import * as staffReset from '@/app/api/v1/staff/[id]/reset-password/route';
import * as staffDeactivate from '@/app/api/v1/staff/[id]/deactivate/route';
import { DEFAULT_INITIAL_PASSWORD, hashPassword } from '@/server/auth/password';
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

const signInBody = (niatId: string, password = PASSWORD) => ({
  method: 'POST',
  body: { niatId, password },
});

describe('staff sign-in, sessions and sign-out (FR-01)', () => {
  it('signs in, sets a secure session cookie, and stores only the token hash', async () => {
    const res = await call(signIn.POST, signInBody(' 0 '));
    expect(res.status).toBe(200);
    const body = await json<{
      data: { user: { role: string; niatId: string; email: string }; mustChangePassword: boolean };
    }>(res);
    expect(body.data.user).toMatchObject({
      role: 'CENTRAL_MANAGER',
      niatId: '0',
      email: 'cm@example.org',
    });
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

  it('matches the NIAT ID case-insensitively', async () => {
    const res = await call(signIn.POST, signInBody('n-la-a'));
    expect(res.status).toBe(200);
    expect((await json<{ data: { user: { niatId: string } } }>(res)).data.user.niatId).toBe(
      'N-LA-A',
    );
  });

  it('no longer accepts an email to sign in', async () => {
    const legacy = await call(signIn.POST, {
      method: 'POST',
      body: { email: 'cm@example.org', password: PASSWORD },
    });
    expect(legacy.status).toBe(422);
    expect((await json(legacy)).error.code).toBe('VALIDATION_FAILED');
    expect((await call(signIn.POST, signInBody('   '))).status).toBe(422);
    // An email typed into the NIAT ID field is just an unknown NIAT ID.
    const asId = await call(signIn.POST, signInBody('cm@example.org'));
    expect(asId.status).toBe(401);
    expect((await json(asId)).error.message).toBe(SIGN_IN_FAILED);
  });

  it('refuses wrong passwords, unknown NIAT IDs and deactivated accounts with the same message', async () => {
    expect(SIGN_IN_FAILED).toBe('NIAT ID or password is incorrect, or the account is not active.');
    await env.db
      .update(users)
      .set({ status: 'DEACTIVATED', deactivatedAt: NOW, version: 3 })
      .where(eq(users.id, env.people.la2.id));
    for (const [niatId, password] of [
      ['0', 'wrong password!'],
      ['N-NOBODY', PASSWORD],
      ['N-LA-B', PASSWORD],
    ] as const) {
      const res = await call(signIn.POST, signInBody(niatId, password));
      expect(res.status).toBe(401);
      expect((await json(res)).error.message).toBe(SIGN_IN_FAILED);
      expect(res.headers.get('set-cookie')).toBeNull();
    }
  });

  it('throttles repeated failures (429) per NIAT ID, whatever its case', async () => {
    for (let i = 0; i < 5; i++)
      expect(
        (await call(signIn.POST, signInBody(i % 2 ? 'n-la-a' : 'N-LA-A', 'nope nope nope'))).status,
      ).toBe(401);
    const blocked = await call(signIn.POST, signInBody('N-LA-A'));
    expect(blocked.status).toBe(429);
    expect((await json(blocked)).error.code).toBe('RATE_LIMITED');
    env.setNow(new Date(NOW.getTime() + 16 * 60 * 1000)); // window passed
    expect((await call(signIn.POST, signInBody('N-LA-A'))).status).toBe(200);
  });

  it('returns the session, ends it on sign-out, and refuses requests without one (401)', async () => {
    const cookie = await env.signIn('0');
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
    const cookie = await env.signIn('0');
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
    const cm = await env.signIn('0');
    const la = await env.signIn('N-LA-A');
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
    const cookie = await env.signIn('0');
    const evil = await call(staff.POST, {
      method: 'POST',
      cookie,
      origin: 'https://evil.example',
      body: { name: 'X', niatId: 'N-X', role: 'INSTRUCTOR' },
    });
    expect(evil.status).toBe(403);
    expect((await json(evil)).error.code).toBe('CSRF_REJECTED');
    expect((await call(signIn.POST, { ...signInBody('0'), origin: null })).status).toBe(403);
    const skip = await call(skipPasswordChange.POST, {
      method: 'POST',
      cookie,
      origin: 'https://evil.example',
    });
    expect(skip.status).toBe(403);
  });
});

describe('student NIAT ID + password sign-in (replaces NxtWave SSO for now)', () => {
  it('signs a student in with the initial password, asks for a change, then accepts the new one', async () => {
    const initial = DEFAULT_INITIAL_PASSWORD;
    await env.db
      .update(users)
      .set({
        passwordHash: await hashPassword(initial),
        mustChangePassword: true,
        version: env.people.student.version + 1,
      })
      .where(eq(users.id, env.people.student.id));
    const res = await call(signIn.POST, signInBody('n-stu-1', initial));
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
    expect((await call(signIn.POST, signInBody('N-STU-1', initial))).status).toBe(401);
    const again = await call(signIn.POST, signInBody('N-STU-1', 'mine-1234'));
    expect(again.status).toBe(200);
    expect(
      (await json<{ data: { mustChangePassword: boolean } }>(again)).data.mustChangePassword,
    ).toBe(false);
  });

  it('refuses a deactivated student', async () => {
    await env.db
      .update(users)
      .set({
        passwordHash: await hashPassword(DEFAULT_INITIAL_PASSWORD),
        status: 'DEACTIVATED',
        deactivatedAt: NOW,
        version: env.people.student.version + 1,
      })
      .where(eq(users.id, env.people.student.id));
    const res = await call(signIn.POST, signInBody('N-STU-1', DEFAULT_INITIAL_PASSWORD));
    expect(res.status).toBe(401);
    expect((await json(res)).error.message).toBe(SIGN_IN_FAILED);
  });
});

describe('first passwords and the first Central Manager (Q-17, Q-18 decisions)', () => {
  it('a created person gets the initial password, is gated until they change or keep it, and the password is never replayed', async () => {
    const cm = await env.signIn('0');
    const key = crypto.randomUUID();
    const created = await call(staff.POST, {
      method: 'POST',
      cookie: cm,
      key,
      body: { name: 'Priya', niatId: 'N24PRIYA01', role: 'LAB_ASSOCIATE' },
    });
    expect(created.status).toBe(201);
    const { data } = await json<{
      data: {
        staff: { id: string; niatId: string; email: string | null };
        temporaryPassword: string;
      };
    }>(created);
    expect(data.staff).toMatchObject({ niatId: 'N24PRIYA01', email: null });
    expect(data.temporaryPassword).toBe(DEFAULT_INITIAL_PASSWORD);
    const replay = await json<{ data: Record<string, unknown> }>(
      await call(staff.POST, {
        method: 'POST',
        cookie: cm,
        key,
        body: { name: 'Priya', niatId: 'N24PRIYA01', role: 'LAB_ASSOCIATE' },
      }),
    );
    expect(replay.data.temporaryPassword).toBeUndefined();
    expect(replay.data.temporaryPasswordShownOnce).toBe(true);

    // First sign-in: everything except session/change-password/sign-out is refused until the password changes.
    const priya = await env.signIn('N24PRIYA01', data.temporaryPassword);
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
    const sameAsNiatId = await call(changePassword.POST, {
      method: 'POST',
      cookie: priya,
      body: { currentPassword: data.temporaryPassword, newPassword: 'n24priya01' },
    });
    expect(sameAsNiatId.status).toBe(422);
    const changed = await call(changePassword.POST, {
      method: 'POST',
      cookie: priya,
      body: { currentPassword: data.temporaryPassword, newPassword: 'a much better passphrase' },
    });
    expect(changed.status).toBe(204);
    expect((await call(session.GET, { cookie: priya })).status).toBe(200); // current session kept
    expect((await call(signIn.POST, signInBody('N24PRIYA01', data.temporaryPassword))).status).toBe(
      401,
    );

    // Lab Associate's own Home is a later milestone: the CM Home is refused, not just hidden.
    expect((await call(home.GET, { cookie: priya })).status).toBe(403);
  });

  it('reset-password puts the person back on the initial password and ends their sessions', async () => {
    const cm = await env.signIn('0');
    const la = await env.signIn('N-LA-A');
    const res = await call(staffReset.POST, {
      method: 'POST',
      cookie: cm,
      params: { id: env.people.la.id },
      body: {},
    });
    expect(res.status).toBe(200);
    const { data } = await json<{ data: { temporaryPassword: string } }>(res);
    expect(data.temporaryPassword).toBe(DEFAULT_INITIAL_PASSWORD);
    expect((await call(session.GET, { cookie: la })).status).toBe(401);
    expect((await call(signIn.POST, signInBody('N-LA-A'))).status).toBe(401);
    const back = await call(signIn.POST, signInBody('N-LA-A', data.temporaryPassword));
    expect(back.status).toBe(200);
    expect(
      (await json<{ data: { mustChangePassword: boolean } }>(back)).data.mustChangePassword,
    ).toBe(true);
    const forbidden = await call(staffReset.POST, {
      method: 'POST',
      cookie: await env.signIn('N-LA-B'),
      params: { id: env.people.la.id },
      body: {},
    });
    expect(forbidden.status).toBe(403);
  });

  it('the operator command creates the first CM once, with a forced password change', async () => {
    await expect(
      bootstrapCentralManager(env.db, { niatId: 'N-BOSS', name: 'Boss' }),
    ).rejects.toThrow(/already exists/);
    await env.db
      .update(users)
      .set({ status: 'DEACTIVATED', deactivatedAt: NOW, version: 3 })
      .where(eq(users.id, env.people.cm.id));
    // The default NIAT ID '0' still belongs to the deactivated CM (people are deactivated, never deleted).
    await expect(bootstrapCentralManager(env.db, { name: 'Boss' })).rejects.toThrow(
      /NIAT ID is already used/,
    );
    await expect(
      bootstrapCentralManager(env.db, { niatId: 'N-BOSS', email: 'CM@example.org', name: 'Boss' }),
    ).rejects.toThrow(/email is already used/);
    const created = await bootstrapCentralManager(env.db, { niatId: ' N-BOSS ', name: 'Boss' });
    expect(created).toMatchObject({ niatId: 'N-BOSS', email: null });
    const [row] = await env.db.select().from(users).where(eq(users.id, created.id));
    expect(row).toMatchObject({ role: 'CENTRAL_MANAGER', mustChangePassword: true });
    expect(row!.passwordHash).toMatch(/^\$argon2id\$/);
    expect(row!.passwordHash).not.toContain(created.temporaryPassword);
    const res = await call(signIn.POST, signInBody('n-boss', created.temporaryPassword));
    expect(
      (await json<{ data: { mustChangePassword: boolean } }>(res)).data.mustChangePassword,
    ).toBe(true);
  });
});

describe('keeping the initial password: POST /auth/skip-password-change', () => {
  /** Puts the CM back on a must-change password, as a reset would, and signs them in. */
  async function cmMustChange() {
    await env.db
      .update(users)
      .set({ mustChangePassword: true, version: 3 })
      .where(eq(users.id, env.people.cm.id));
    const res = await call(signIn.POST, signInBody('0'));
    expect(
      (await json<{ data: { mustChangePassword: boolean } }>(res)).data.mustChangePassword,
    ).toBe(true);
    return cookieFrom(res);
  }

  it('clears mustChangePassword, keeps the same password, and allows normal API access both before and after skipping', async () => {
    const cookie = await cmMustChange();
    // Normal password sign-in is not blocked from accessing portal content even while mustChangePassword is true.
    expect((await call(home.GET, { cookie })).status).toBe(200);

    const skipped = await call(skipPasswordChange.POST, { method: 'POST', cookie });
    expect(skipped.status).toBe(204);
    const [row] = await env.db.select().from(users).where(eq(users.id, env.people.cm.id));
    expect(row).toMatchObject({ mustChangePassword: false, version: 4 });

    // Same session, now ungated: session reports no pending change and the API works normally.
    const s = await json<{ data: { mustChangePassword: boolean } }>(
      await call(session.GET, { cookie }),
    );
    expect(s.data.mustChangePassword).toBe(false);
    expect((await call(home.GET, { cookie })).status).toBe(200);
    expect((await call(staff.GET, { cookie })).status).toBe(200);

    // The password itself is unchanged, and the next sign-in is not asked to change it.
    const again = await call(signIn.POST, signInBody('0'));
    expect(again.status).toBe(200);
    expect(
      (await json<{ data: { mustChangePassword: boolean } }>(again)).data.mustChangePassword,
    ).toBe(false);
  });

  it('is harmless when no change is pending, and the person can still change their password later', async () => {
    const cookie = await env.signIn('N-LA-A');
    expect((await call(skipPasswordChange.POST, { method: 'POST', cookie })).status).toBe(204);
    const [row] = await env.db.select().from(users).where(eq(users.id, env.people.la.id));
    expect(row).toMatchObject({ mustChangePassword: false, version: 2 }); // nothing written
    const changed = await call(changePassword.POST, {
      method: 'POST',
      cookie,
      body: { currentPassword: PASSWORD, newPassword: 'another good passphrase' },
    });
    expect(changed.status).toBe(204);
  });

  it('a new person can keep the initial password and get to work', async () => {
    const cm = await env.signIn('0');
    const created = await call(staff.POST, {
      method: 'POST',
      cookie: cm,
      body: { name: 'Ravi', niatId: 'N24RAVI01', role: 'LAB_ASSOCIATE' },
    });
    expect(created.status).toBe(201);
    const ravi = await env.signIn('N24RAVI01', DEFAULT_INITIAL_PASSWORD);
    const before = await json<{ data: { mustChangePassword: boolean } }>(
      await call(session.GET, { cookie: ravi }),
    );
    expect(before.data.mustChangePassword).toBe(true);
    expect((await call(skipPasswordChange.POST, { method: 'POST', cookie: ravi })).status).toBe(
      204,
    );
    const after = await json<{ data: { mustChangePassword: boolean } }>(
      await call(session.GET, { cookie: ravi }),
    );
    expect(after.data.mustChangePassword).toBe(false);
    // Signing in again with the kept initial password works and asks nothing.
    const again = await call(signIn.POST, signInBody('n24ravi01', DEFAULT_INITIAL_PASSWORD));
    expect(again.status).toBe(200);
    expect(
      (await json<{ data: { mustChangePassword: boolean } }>(again)).data.mustChangePassword,
    ).toBe(false);
  });

  it('needs a session: without one it is refused (401) and changes nothing', async () => {
    await env.db
      .update(users)
      .set({ mustChangePassword: true, version: 3 })
      .where(eq(users.id, env.people.cm.id));
    expect((await call(skipPasswordChange.POST, { method: 'POST' })).status).toBe(401);
    expect(
      (
        await call(skipPasswordChange.POST, {
          method: 'POST',
          cookie: 'lip_session=forged-token',
        })
      ).status,
    ).toBe(401);
    const [row] = await env.db.select().from(users).where(eq(users.id, env.people.cm.id));
    expect(row!.mustChangePassword).toBe(true);
  });

  it('a deactivated person cannot use it: their session has ended', async () => {
    const cm = await env.signIn('0');
    const la = await env.signIn('N-LA-A');
    await call(staffDeactivate.POST, {
      method: 'POST',
      cookie: cm,
      params: { id: env.people.la.id },
      body: { expectedVersion: 2 },
    });
    expect((await call(skipPasswordChange.POST, { method: 'POST', cookie: la })).status).toBe(401);
  });
});

describe('people are identified by NIAT ID; email is optional (POST/PATCH /staff)', () => {
  it('creates and edits staff without an email and refuses a duplicate NIAT ID', async () => {
    const cm = await env.signIn('0');
    const created = await call(staff.POST, {
      method: 'POST',
      cookie: cm,
      body: { name: 'Meena', niatId: 'N24MEENA1', role: 'INSTRUCTOR' },
    });
    expect(created.status).toBe(201);
    const meena = (
      await json<{ data: { staff: { id: string; niatId: string; email: string | null } } }>(created)
    ).data.staff;
    expect(meena).toMatchObject({ niatId: 'N24MEENA1', email: null });

    // NIAT ID is required.
    const missing = await call(staff.POST, {
      method: 'POST',
      cookie: cm,
      body: { name: 'No ID', email: 'noid@example.org', role: 'INSTRUCTOR' },
    });
    expect(missing.status).toBe(422);
    expect(
      (await json<{ error: { fieldErrors: { path: string }[] } }>(missing)).error.fieldErrors.map(
        (f) => f.path,
      ),
    ).toContain('niatId');

    // Duplicate NIAT ID (any case) is refused with a field error, on create and on edit.
    for (const niatId of ['n24meena1', 'N-LA-A', '0']) {
      const dup = await call(staff.POST, {
        method: 'POST',
        cookie: cm,
        body: { name: 'Dup', niatId, role: 'LAB_ASSOCIATE' },
      });
      expect(dup.status).toBe(409);
      const body = await json<{
        error: { code: string; fieldErrors: { path: string }[] };
      }>(dup);
      expect(body.error.code).toBe('DUPLICATE');
      expect(body.error.fieldErrors.map((f) => f.path)).toEqual(['niatId']);
    }
    const dupEdit = await call(staffOne.PATCH, {
      method: 'PATCH',
      cookie: cm,
      params: { id: meena.id },
      body: { expectedVersion: 1, niatId: 'n-la-b' },
    });
    expect(dupEdit.status).toBe(409);

    // Adding, then clearing, an email; changing the NIAT ID.
    const withEmail = await call(staffOne.PATCH, {
      method: 'PATCH',
      cookie: cm,
      params: { id: meena.id },
      body: { expectedVersion: 1, email: 'Meena@Example.org' },
    });
    expect(withEmail.status).toBe(200);
    expect((await json<{ data: { email: string } }>(withEmail)).data.email).toBe(
      'meena@example.org',
    );
    const renamed = await call(staffOne.PATCH, {
      method: 'PATCH',
      cookie: cm,
      params: { id: meena.id },
      body: { expectedVersion: 2, niatId: 'N24MEENA2', email: null },
    });
    expect(renamed.status).toBe(200);
    expect(
      (await json<{ data: { niatId: string; email: string | null } }>(renamed)).data,
    ).toMatchObject({ niatId: 'N24MEENA2', email: null });

    // The person signs in with the new NIAT ID only.
    expect(
      (await call(signIn.POST, signInBody('N24MEENA1', DEFAULT_INITIAL_PASSWORD))).status,
    ).toBe(401);
    expect(
      (await call(signIn.POST, signInBody('N24MEENA2', DEFAULT_INITIAL_PASSWORD))).status,
    ).toBe(200);

    // Two people without an email can coexist; search finds people by NIAT ID.
    expect(
      (
        await call(staff.POST, {
          method: 'POST',
          cookie: cm,
          body: { name: 'Kiran', niatId: 'N24KIRAN1', email: '', role: 'LAB_ASSOCIATE' },
        })
      ).status,
    ).toBe(201);
    const found = await json<{ data: { niatId: string }[] }>(
      await call(staff.GET, { cookie: cm, query: { q: 'n24kiran' } }),
    );
    expect(found.data.map((p) => p.niatId)).toEqual(['N24KIRAN1']);
  });
});

describe('page guard (built now, wired at frontend integration)', () => {
  it('sends people without a session to sign-in, refuses other roles, and allows the CM', async () => {
    const policy = env.runtime.config.session;
    expect((await resolvePageAccess(env.db, undefined, 'CENTRAL_MANAGER', NOW, policy)).kind).toBe(
      'sign-in',
    );
    const la = (await env.signIn('N-LA-A')).split('=')[1];
    expect((await resolvePageAccess(env.db, la, 'CENTRAL_MANAGER', NOW, policy)).kind).toBe(
      'wrong-role',
    );
    const cm = (await env.signIn('0')).split('=')[1];
    const ok = await resolvePageAccess(env.db, cm, 'CENTRAL_MANAGER', NOW, policy);
    expect(ok.kind).toBe('allowed');
  });
});
