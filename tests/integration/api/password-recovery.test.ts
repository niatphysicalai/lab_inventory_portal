import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { passwordResetOtps, sessions, users } from '@/server/db/schema';
import * as signIn from '@/app/api/v1/auth/sign-in/route';
import * as sessionRoute from '@/app/api/v1/auth/session/route';
import * as changePassword from '@/app/api/v1/auth/change-password/route';
import * as skipPasswordChange from '@/app/api/v1/auth/skip-password-change/route';
import * as recoveryLookup from '@/app/api/v1/auth/recovery/lookup/route';
import * as recoveryRequestOtp from '@/app/api/v1/auth/recovery/request-otp/route';
import * as recoveryVerifyOtp from '@/app/api/v1/auth/recovery/verify-otp/route';
import * as recoveryContact from '@/app/api/v1/auth/recovery/contact/route';
import * as itemsRoute from '@/app/api/v1/items/route';
import * as shipmentRoute from '@/app/api/v1/shipments/[id]/route';
import * as receiveRoute from '@/app/api/v1/shipments/[id]/receive/route';
import * as studentRequestsRoute from '@/app/api/v1/student-requests/route';
import * as lmTransferRequestsRoute from '@/app/api/v1/lm/transfer-requests/route';
import * as centralRequestsRoute from '@/app/api/v1/central-requests/route';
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

describe('password recovery contacts & OTP sign-in flow', () => {
  it('lets any signed-in user save recovery email/phone and rejects duplicates', async () => {
    const res = await call(signIn.POST, {
      method: 'POST',
      body: { niatId: 'N-LA-A', password: PASSWORD },
    });
    expect(res.status).toBe(200);
    const cookie = cookieFrom(res);

    const updated = await call(recoveryContact.PATCH, {
      method: 'PATCH',
      cookie,
      body: { email: 'la.recovery@example.org', phone: '9876543210' },
    });
    expect(updated.status).toBe(200);
    const body = await json<{ data: { user: { email: string; phone: string } } }>(updated);
    expect(body.data.user.email).toBe('la.recovery@example.org');
    expect(body.data.user.phone).toBe('+919876543210');

    // Another user cannot claim the same phone number.
    const cmRes = await call(signIn.POST, {
      method: 'POST',
      body: { niatId: '0', password: PASSWORD },
    });
    const dup = await call(recoveryContact.PATCH, {
      method: 'PATCH',
      cookie: cookieFrom(cmRes),
      body: { phone: '+91 98765 43210' },
    });
    expect(dup.status).toBe(422);
    const dupBody = await json<{ error: { fieldErrors?: { path: string }[] } }>(dup);
    expect(dupBody.error.fieldErrors?.[0]?.path).toBe('phone');

    // Phone number is compulsory (cannot be cleared), while email is optional (can be cleared).
    const clearPhone = await call(recoveryContact.PATCH, {
      method: 'PATCH',
      cookie,
      body: { phone: '' },
    });
    expect(clearPhone.status).toBe(422);
    expect(
      (await json<{ error: { fieldErrors?: { path: string }[] } }>(clearPhone)).error
        .fieldErrors?.[0]?.path,
    ).toBe('phone');

    const clearEmail = await call(recoveryContact.PATCH, {
      method: 'PATCH',
      cookie,
      body: { email: null, phone: '9876543210' },
    });
    expect(clearEmail.status).toBe(200);
    expect(
      (await json<{ data: { user: { email: string | null } } }>(clearEmail)).data.user.email,
    ).toBeNull();
  });

  it('allows normal sign-in without forcing password change, but requires phone number to raise requests', async () => {
    // Remove phone from student and LA and set mustChangePassword=true on student to test both rules.
    await env.db
      .update(users)
      .set({ phone: null, mustChangePassword: true, version: env.people.student.version + 1 })
      .where(eq(users.id, env.people.student.id));
    await env.db
      .update(users)
      .set({ phone: null, version: 3 })
      .where(eq(users.id, env.people.la.id));
    await env.db
      .update(users)
      .set({ phone: null, version: 3 })
      .where(eq(users.id, env.people.cm.id));

    // Student with mustChangePassword=true can still access the portal directly (no forced password-change wall).
    const studentCookie = await env.studentCookie();
    const studentAccess = await resolvePageAccess(
      env.db,
      studentCookie.split('=')[1]!,
      'STUDENT',
      NOW,
      { idleHours: 12, absoluteDays: 7 },
    );
    expect(studentAccess.kind).toBe('allowed');

    // Add an item to Lab A via CM -> LA receipt so we can attempt a real borrow request.
    const cmCookie = await env.signIn('0');
    const laCookie = await env.signIn('N-LA-A');
    const itemRes = await call(itemsRoute.POST, {
      method: 'POST',
      cookie: cmCookie,
      body: {
        name: 'Arduino Uno',
        quantity: 2,
        unitCostPaise: 50000,
        destinationLabId: env.people.labA.id,
      },
    });
    expect(itemRes.status).toBe(201);
    const createdItem = (await json<{ data: { id: string; shipmentId?: string } }>(itemRes)).data;
    const itemId = createdItem.id;
    if (createdItem.shipmentId) {
      const shRes = await call(shipmentRoute.GET, {
        cookie: laCookie,
        params: { id: createdItem.shipmentId },
      });
      const sh = (await json<{ data: { version: number; lines: { id: string }[] } }>(shRes)).data;
      const recRes = await call(receiveRoute.POST, {
        method: 'POST',
        cookie: laCookie,
        params: { id: createdItem.shipmentId },
        body: {
          expectedVersion: sh.version,
          lines: [{ shipmentLineId: sh.lines[0]!.id, quantityAccepted: 2, quantityFlagged: 0 }],
        },
      });
      expect(recRes.status).toBe(200);
    }

    // 1. Student request without phone is refused with 422 (path: 'phone').
    const stBlocked = await call(studentRequestsRoute.POST, {
      method: 'POST',
      cookie: studentCookie,
      body: { itemId, quantity: 1, reason: 'Robotics demo' },
    });
    expect(stBlocked.status).toBe(422);
    expect(
      (await json<{ error: { fieldErrors?: { path: string }[] } }>(stBlocked)).error
        .fieldErrors?.[0]?.path,
    ).toBe('phone');

    // Saving a phone number (email optional) unblocks the student request immediately.
    const stSavePhone = await call(recoveryContact.PATCH, {
      method: 'PATCH',
      cookie: studentCookie,
      body: { phone: '9876511111' },
    });
    expect(stSavePhone.status).toBe(200);
    const stOk = await call(studentRequestsRoute.POST, {
      method: 'POST',
      cookie: studentCookie,
      body: { itemId, quantity: 1, reason: 'Robotics demo' },
    });
    expect(stOk.status).toBe(201);

    // 2. Lab Manager transfer request without phone is refused, then succeeds after saving phone.
    const lmBlocked = await call(lmTransferRequestsRoute.POST, {
      method: 'POST',
      cookie: laCookie,
      body: { lines: [{ description: 'Breadboard', quantity: 2 }], reason: 'Workshop' },
    });
    expect(lmBlocked.status).toBe(422);
    expect(
      (await json<{ error: { fieldErrors?: { path: string }[] } }>(lmBlocked)).error
        .fieldErrors?.[0]?.path,
    ).toBe('phone');
    expect(
      (
        await call(recoveryContact.PATCH, {
          method: 'PATCH',
          cookie: laCookie,
          body: { phone: '9876522222' },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await call(lmTransferRequestsRoute.POST, {
          method: 'POST',
          cookie: laCookie,
          body: { lines: [{ description: 'Breadboard', quantity: 2 }], reason: 'Workshop' },
        })
      ).status,
    ).toBe(201);

    // 3. Central Manager campus request without phone is refused, then succeeds after saving phone.
    const cmBlocked = await call(centralRequestsRoute.POST, {
      method: 'POST',
      cookie: cmCookie,
      body: { labId: env.people.labA.id, lines: [{ itemId, quantity: 1 }], reason: 'Recall' },
    });
    expect(cmBlocked.status).toBe(422);
    expect(
      (await json<{ error: { fieldErrors?: { path: string }[] } }>(cmBlocked)).error
        .fieldErrors?.[0]?.path,
    ).toBe('phone');
    expect(
      (
        await call(recoveryContact.PATCH, {
          method: 'PATCH',
          cookie: cmCookie,
          body: { phone: '9876533333' },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await call(centralRequestsRoute.POST, {
          method: 'POST',
          cookie: cmCookie,
          body: { labId: env.people.labA.id, lines: [{ itemId, quantity: 1 }], reason: 'Recall' },
        })
      ).status,
    ).toBe(201);
  });

  it('completes lookup → OTP send (hashed in DB) → OTP verify → direct sign-in with optional password reset', async () => {
    // Give Lab Manager A a phone number too, and sign in once to verify old sessions get revoked.
    const priorSignIn = await call(signIn.POST, {
      method: 'POST',
      body: { niatId: 'N-LA-A', password: PASSWORD },
    });
    const priorCookie = cookieFrom(priorSignIn);
    await call(recoveryContact.PATCH, {
      method: 'PATCH',
      cookie: priorCookie,
      body: { phone: '9876501234' },
    });

    // 1. Lookup returns masked email & phone; unknown/deactivated returns empty list.
    const lookupRes = await call(recoveryLookup.POST, {
      method: 'POST',
      body: { niatId: 'n-la-a' },
    });
    expect(lookupRes.status).toBe(200);
    const lookup = await json<{ data: { channels: { channel: string; masked: string }[] } }>(
      lookupRes,
    );
    expect(lookup.data.channels).toEqual([
      { channel: 'EMAIL', masked: 'la***@example.org' },
      { channel: 'PHONE', masked: '+91 ••••••1234' },
    ]);

    const missingLookup = await call(recoveryLookup.POST, {
      method: 'POST',
      body: { niatId: 'DOES-NOT-EXIST' },
    });
    expect(missingLookup.status).toBe(200);
    expect((await json<{ data: { channels: unknown[] } }>(missingLookup)).data.channels).toEqual(
      [],
    );

    // 2. Request OTP via PHONE; code hash (never plaintext) is stored in DB.
    const otpRes = await call(recoveryRequestOtp.POST, {
      method: 'POST',
      body: { niatId: 'N-LA-A', channel: 'PHONE' },
    });
    expect(otpRes.status).toBe(200);
    const otpData = await json<{
      data: { channel: string; masked: string; devCode?: string; resendAfterSeconds: number };
    }>(otpRes);
    expect(otpData.data.channel).toBe('PHONE');
    expect(otpData.data.masked).toBe('+91 ••••••1234');
    expect(otpData.data.devCode).toMatch(/^\d{6}$/);

    const [otpRow] = await env.db
      .select()
      .from(passwordResetOtps)
      .where(eq(passwordResetOtps.userId, env.people.la.id));
    expect(otpRow).toBeTruthy();
    expect(otpRow!.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(otpRow!.codeHash).not.toContain(otpData.data.devCode!);

    // Immediate resend is blocked by 60-second cooldown.
    const resendTooSoon = await call(recoveryRequestOtp.POST, {
      method: 'POST',
      body: { niatId: 'N-LA-A', channel: 'PHONE' },
    });
    expect(resendTooSoon.status).toBe(429);

    // 3. Verify OTP signs in directly, revokes old session, and marks viaOtp = true on change-password gate.
    const verifyRes = await call(recoveryVerifyOtp.POST, {
      method: 'POST',
      body: { niatId: 'N-LA-A', code: otpData.data.devCode! },
    });
    expect(verifyRes.status).toBe(200);
    const verifyBody = await json<{ data: { mustChangePassword: boolean } }>(verifyRes);
    expect(verifyBody.data.mustChangePassword).toBe(true);
    const otpCookie = cookieFrom(verifyRes);
    expect(otpCookie).toMatch(/^lip_session=/);

    // Prior session was revoked.
    const oldSessionCheck = await call(sessionRoute.GET, { cookie: priorCookie });
    expect(oldSessionCheck.status).toBe(401);

    // Replay of the same OTP is refused.
    const replay = await call(recoveryVerifyOtp.POST, {
      method: 'POST',
      body: { niatId: 'N-LA-A', code: otpData.data.devCode! },
    });
    expect(replay.status).toBe(401);

    // Page access reports change-password with viaOtp = true.
    const otpToken = otpCookie.split('=')[1]!;
    const access = await resolvePageAccess(env.db, otpToken, 'LAB_ASSOCIATE', NOW, {
      idleHours: 12,
      absoluteDays: 7,
    });
    expect(access.kind).toBe('change-password');
    if (access.kind === 'change-password') {
      expect(access.viaOtp).toBe(true);
    }

    // 4. User can set a new password WITHOUT entering currentPassword.
    const newPass = 'FreshPassword#2026!';
    const resetPw = await call(changePassword.POST, {
      method: 'POST',
      cookie: otpCookie,
      body: { newPassword: newPass },
    });
    expect(resetPw.status).toBe(204);

    // One-time otpVerifiedAt privilege is cleared, so changing password again requires currentPassword.
    const [liveSession] = await env.db
      .select()
      .from(sessions)
      .where(eq(sessions.userId, env.people.la.id));
    expect(liveSession?.otpVerifiedAt).toBeNull();

    const withoutCurrent = await call(changePassword.POST, {
      method: 'POST',
      cookie: otpCookie,
      body: { newPassword: 'AnotherPassword#99!' },
    });
    expect(withoutCurrent.status).toBe(422);

    // Signing in with the new password succeeds.
    const nextSignIn = await call(signIn.POST, {
      method: 'POST',
      body: { niatId: 'N-LA-A', password: newPass },
    });
    expect(nextSignIn.status).toBe(200);
  });

  it('allows skipping password change right after OTP sign-in to enter workspace directly', async () => {
    const otpRes = await call(recoveryRequestOtp.POST, {
      method: 'POST',
      body: { niatId: '0', channel: 'EMAIL' },
    });
    const code = (await json<{ data: { devCode: string } }>(otpRes)).data.devCode;

    const verifyRes = await call(recoveryVerifyOtp.POST, {
      method: 'POST',
      body: { niatId: '0', code },
    });
    expect(verifyRes.status).toBe(200);
    const cookie = cookieFrom(verifyRes);

    // Skip the optional password change prompt.
    const skipRes = await call(skipPasswordChange.POST, { method: 'POST', cookie });
    expect(skipRes.status).toBe(204);

    // Now the session has full access to workspace and otpVerifiedAt is cleared.
    const access = await resolvePageAccess(env.db, cookie.split('=')[1]!, 'CENTRAL_MANAGER', NOW, {
      idleHours: 12,
      absoluteDays: 7,
    });
    expect(access.kind).toBe('allowed');
  });

  it('invalidates OTP after 5 wrong guesses, rejects expired OTPs, and blocks deactivated accounts', async () => {
    const otpRes = await call(recoveryRequestOtp.POST, {
      method: 'POST',
      body: { niatId: '0', channel: 'EMAIL' },
    });
    const code = (await json<{ data: { devCode: string } }>(otpRes)).data.devCode;
    const wrong = code === '000000' ? '999999' : '000000';

    for (let i = 0; i < 5; i++) {
      const r = await call(recoveryVerifyOtp.POST, {
        method: 'POST',
        body: { niatId: '0', code: wrong },
      });
      expect(r.status).toBe(401);
    }

    // Even the right code is now rejected because 5 failures consumed the OTP.
    const afterCap = await call(recoveryVerifyOtp.POST, {
      method: 'POST',
      body: { niatId: '0', code },
    });
    expect(afterCap.status).toBe(401);

    // Advance clock past cooldown, request another OTP, then advance past 10-min TTL.
    env.setNow(new Date(NOW.getTime() + 70_000));
    const otp2Res = await call(recoveryRequestOtp.POST, {
      method: 'POST',
      body: { niatId: '0', channel: 'EMAIL' },
    });
    expect(otp2Res.status).toBe(200);
    const code2 = (await json<{ data: { devCode: string } }>(otp2Res)).data.devCode;

    env.setNow(new Date(NOW.getTime() + 70_000 + 11 * 60 * 1000));
    const expired = await call(recoveryVerifyOtp.POST, {
      method: 'POST',
      body: { niatId: '0', code: code2 },
    });
    expect(expired.status).toBe(401);

    // Deactivated account cannot request an OTP.
    await env.db
      .update(users)
      .set({ status: 'DEACTIVATED', deactivatedAt: NOW, version: 3 })
      .where(eq(users.id, env.people.la2.id));
    const deact = await call(recoveryRequestOtp.POST, {
      method: 'POST',
      body: { niatId: 'N-LA-B', channel: 'EMAIL' },
    });
    expect(deact.status).toBe(422);
  });
});
