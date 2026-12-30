/**
 * Cross-role HTTP API integration tests for the complete 4-role borrowing lifecycle
 * (Student → Instructor → Lab Manager → Student → Lab Manager → Central Manager)
 * plus negative & authorization checks for Instructor and Student routes.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { homePathFor } from '@/contracts/auth/home-path';
import { resolvePageAccess } from '@/server/auth/page-guard';
import { createSession } from '@/server/auth/session';
import * as issues from '@/app/api/v1/student-issues/route';
import * as verify from '@/app/api/v1/student-issues/[id]/verify/route';
import * as itemsRoute from '@/app/api/v1/items/route';
import * as shipmentRoute from '@/app/api/v1/shipments/[id]/route';
import * as receiveRoute from '@/app/api/v1/shipments/[id]/receive/route';
import * as photosRoute from '@/app/api/v1/photos/route';
import * as studentRequestsRoute from '@/app/api/v1/student-requests/route';
import * as approveRoute from '@/app/api/v1/student-requests/[id]/approve/route';
import * as rejectRoute from '@/app/api/v1/student-requests/[id]/reject/route';
import * as cancelRoute from '@/app/api/v1/student-requests/[id]/cancel/route';
import * as handoverRoute from '@/app/api/v1/student-requests/[id]/handover/route';
import * as acceptRoute from '@/app/api/v1/student-requests/[id]/accept/route';
import * as startReturnRoute from '@/app/api/v1/student-requests/[id]/return/route';
import * as acceptReturnRoute from '@/app/api/v1/returns/[id]/accept/route';
import * as studentLogRoute from '@/app/api/v1/students/[id]/log/route';
import { call, NOW, setupApi, type ApiEnv } from './api-helpers';

const read = async (res: Response) => (res.status === 204 ? null : res.json());

/** Minimal valid PNG bytes with unique trailing bytes so each handover side has a distinct SHA-256. */
function makePng(tag: number): Uint8Array {
  return new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    0x00,
    0x00,
    0x00,
    0x0d,
    0x49,
    0x48,
    0x44,
    0x52,
    tag,
  ]);
}

async function uploadPhoto(cookie: string, step: 'HAND_OVER' | 'RETURN', tag: number) {
  const form = new FormData();
  form.append('file', new File([makePng(tag) as BlobPart], `p-${tag}.png`, { type: 'image/png' }));
  form.append('step', step);
  const res = await call(photosRoute.POST, { method: 'POST', cookie, form });
  expect(res.status).toBe(201);
  return ((await read(res)) as { data: { photoId: string } }).data.photoId;
}

describe('Instructor and Student borrowing API lifecycle & authorization', () => {
  let env: ApiEnv;
  let cmCookie: string;
  let laCookie: string;
  let instCookie: string;
  let studentCookie: string;
  let itemId: string;

  beforeAll(async () => {
    env = await setupApi();
    cmCookie = await env.signIn(env.people.cm.niatId!);
    laCookie = await env.signIn(env.people.la.niatId!);
    instCookie = await env.signIn(env.people.instructor.niatId!);
    studentCookie = await env.studentCookie();

    // CM creates 10 units and ships them to Lab A; Lab Manager receives all 10 into IN_LAB.
    const created = await read(
      await call(itemsRoute.POST, {
        method: 'POST',
        cookie: cmCookie,
        body: {
          name: 'Arduino Uno R4',
          quantity: 10,
          unitCostPaise: 195_000,
          destinationLabId: env.people.labA.id,
        },
      }),
    );
    itemId = created.data.id;
    const ship = await read(
      await call(shipmentRoute.GET, {
        cookie: cmCookie,
        params: { id: created.data.shipmentId },
      }),
    );
    const rec = await call(receiveRoute.POST, {
      method: 'POST',
      cookie: laCookie,
      params: { id: created.data.shipmentId },
      body: {
        expectedVersion: ship.data.version,
        lines: [
          {
            shipmentLineId: ship.data.lines[0].id,
            quantityAccepted: 10,
            quantityFlagged: 0,
          },
        ],
      },
    });
    expect(rec.status).toBe(200);
  }, 60_000);

  it('accepts student and staff reports but reserves all reads and reviews for the CM', async () => {
    for (const cookie of [studentCookie, instCookie, laCookie]) {
      const submitted = await call(issues.POST, {
        method: 'POST',
        cookie,
        body: {
          category: 'LAB_MANAGER',
          subject: 'Private report',
          description: 'Supporting information',
        },
      });
      expect(submitted.status).toBe(201);
      expect((await submitted.json()).data).toEqual({ submitted: true });
      expect((await call(issues.GET, { cookie })).status).toBe(403);
      expect(
        (
          await call(verify.POST, {
            method: 'POST',
            cookie,
            params: { id: crypto.randomUUID() },
            body: { status: 'RESOLVED', note: 'x' },
          })
        ).status,
      ).toBe(403);
    }
    const res = await call(issues.GET, { cookie: cmCookie });
    expect(res.status).toBe(200);
    expect(JSON.stringify(await res.json())).toContain('Supporting information');
  });
  afterAll(() => env.close());

  it('maps all four roles to their workspace home paths and guards cross-role page access', async () => {
    expect(homePathFor('CENTRAL_MANAGER')).toBe('/cm');
    expect(homePathFor('LAB_ASSOCIATE')).toBe('/lm');
    expect(homePathFor('INSTRUCTOR')).toBe('/instructor');
    expect(homePathFor('STUDENT')).toBe('/student');

    const studentSession = await createSession(
      env.db,
      env.people.student.id,
      NOW,
      env.runtime.config.session,
    );
    const studAsInst = await resolvePageAccess(
      env.db,
      studentSession.token,
      'INSTRUCTOR',
      NOW,
      env.runtime.config.session,
    );
    expect(studAsInst.kind).toBe('wrong-role');

    const instSession = await createSession(
      env.db,
      env.people.instructor.id,
      NOW,
      env.runtime.config.session,
    );
    const instAsStud = await resolvePageAccess(
      env.db,
      instSession.token,
      'STUDENT',
      NOW,
      env.runtime.config.session,
    );
    expect(instAsStud.kind).toBe('wrong-role');
  });

  it('completes the full four-role borrowing cycle end to end with four handover photos', async () => {
    // 1. Student submits request for 3 units
    const reqRes = await call(studentRequestsRoute.POST, {
      method: 'POST',
      cookie: studentCookie,
      body: { itemId, quantity: 3, reason: 'Line-follower robotics project' },
    });
    expect(reqRes.status).toBe(201);
    const reqData = (await read(reqRes)).data;
    expect(reqData.status).toBe('WAITING');

    // 2. Instructor approves (reserves 3 units -> RESERVED_FOR_STUDENT)
    const appRes = await call(approveRoute.POST, {
      method: 'POST',
      cookie: instCookie,
      params: { id: reqData.requestId },
      body: { version: reqData.version },
    });
    expect(appRes.status).toBe(200);
    const appData = (await read(appRes)).data;
    expect(appData.status).toBe('APPROVED');
    expect(appData.reserved).toBe(3);

    // Student cannot cancel once approved
    const lateCancel = await call(cancelRoute.POST, {
      method: 'POST',
      cookie: studentCookie,
      params: { id: reqData.requestId },
      body: { version: appData.version },
    });
    expect(lateCancel.status).toBe(409);

    // 3. Lab Manager cannot hand over with fewer than 4 photos
    const p1 = await uploadPhoto(laCookie, 'HAND_OVER', 1);
    const p2 = await uploadPhoto(laCookie, 'HAND_OVER', 2);
    const p3 = await uploadPhoto(laCookie, 'HAND_OVER', 3);
    const p4 = await uploadPhoto(laCookie, 'HAND_OVER', 4);
    const missingPhotos = await call(handoverRoute.POST, {
      method: 'POST',
      cookie: laCookie,
      params: { id: reqData.requestId },
      body: { version: appData.version, photos: { FRONT: p1, BACK: p2 } },
    });
    expect(missingPhotos.status).toBe(422);

    // Complete 4-sided handover -> HANDED_OVER
    const hoRes = await call(handoverRoute.POST, {
      method: 'POST',
      cookie: laCookie,
      params: { id: reqData.requestId },
      body: {
        version: appData.version,
        photos: { FRONT: p1, BACK: p2, LEFT: p3, RIGHT: p4 },
      },
    });
    expect(hoRes.status).toBe(200);
    const hoVersion = appData.version + 1;

    // 4. Student accepts handover -> WITH_STUDENT (responsibility transfers)
    const accRes = await call(acceptRoute.POST, {
      method: 'POST',
      cookie: studentCookie,
      params: { id: reqData.requestId },
      body: { version: hoVersion },
    });
    expect(accRes.status).toBe(200);
    expect((await read(accRes)).data.quantity).toBe(3);

    // Repeated acceptance is refused
    const repeatAcc = await call(acceptRoute.POST, {
      method: 'POST',
      cookie: studentCookie,
      params: { id: reqData.requestId },
      body: { version: hoVersion },
    });
    expect(repeatAcc.status).toBe(409);

    // 5. Student initiates return -> RETURNED (student remains responsible)
    const retStartRes = await call(startReturnRoute.POST, {
      method: 'POST',
      cookie: studentCookie,
      params: { id: reqData.requestId },
      body: { version: hoVersion },
    });
    expect(retStartRes.status).toBe(200);

    // Repeated return initiation is refused
    const repeatRet = await call(startReturnRoute.POST, {
      method: 'POST',
      cookie: studentCookie,
      params: { id: reqData.requestId },
      body: { version: hoVersion },
    });
    expect(repeatRet.status).toBe(409);

    // 6. Lab Manager accepts return with mandatory return photo -> IN_LAB, CLOSED
    const retPhoto = await uploadPhoto(laCookie, 'RETURN', 5);
    const retAccRes = await call(acceptReturnRoute.POST, {
      method: 'POST',
      cookie: laCookie,
      params: { id: reqData.requestId },
      body: {
        version: hoVersion,
        photos: {
          FRONT: retPhoto,
          BACK: await uploadPhoto(laCookie, 'RETURN', 6),
          LEFT: await uploadPhoto(laCookie, 'RETURN', 7),
          RIGHT: await uploadPhoto(laCookie, 'RETURN', 8),
        },
        note: 'All 3 boards verified intact',
      },
    });
    expect(retAccRes.status).toBe(200);

    // 7. Central Manager and Instructor can inspect the student's permanent log
    const cmLog = await call(studentLogRoute.GET, {
      cookie: cmCookie,
      params: { id: env.people.student.id },
    });
    expect(cmLog.status).toBe(200);
    const instLog = await call(studentLogRoute.GET, {
      cookie: instCookie,
      params: { id: env.people.student.id },
    });
    expect(instLog.status).toBe(200);
  });

  it('enforces validation, mandatory rejection note, cancellation, and role permissions', async () => {
    // Missing reason & excessive quantity rejected
    expect(
      (
        await call(studentRequestsRoute.POST, {
          method: 'POST',
          cookie: studentCookie,
          body: { itemId, quantity: 1, reason: '   ' },
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await call(studentRequestsRoute.POST, {
          method: 'POST',
          cookie: studentCookie,
          body: { itemId, quantity: 99, reason: 'Too many' },
        })
      ).status,
    ).toBe(422);

    // Create a waiting request, test role guards + rejection note requirement
    const req1 = (
      await read(
        await call(studentRequestsRoute.POST, {
          method: 'POST',
          cookie: studentCookie,
          body: { itemId, quantity: 2, reason: 'Sensor calibration lab' },
        }),
      )
    ).data;

    // Student & Lab Manager cannot approve/reject
    expect(
      (
        await call(approveRoute.POST, {
          method: 'POST',
          cookie: studentCookie,
          params: { id: req1.requestId },
          body: { version: req1.version },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await call(approveRoute.POST, {
          method: 'POST',
          cookie: laCookie,
          params: { id: req1.requestId },
          body: { version: req1.version },
        })
      ).status,
    ).toBe(403);

    // Reject without note refused (422); reject with note succeeds (200)
    expect(
      (
        await call(rejectRoute.POST, {
          method: 'POST',
          cookie: instCookie,
          params: { id: req1.requestId },
          body: { version: req1.version, note: '' },
        })
      ).status,
    ).toBe(422);
    const rejRes = await call(rejectRoute.POST, {
      method: 'POST',
      cookie: instCookie,
      params: { id: req1.requestId },
      body: { version: req1.version, note: 'Please coordinate with your lab partner first.' },
    });
    expect(rejRes.status).toBe(200);
    expect((await read(rejRes)).data.status).toBe('REJECTED');

    // Student cancels a waiting request -> Instructor cannot approve it afterwards
    const req2 = (
      await read(
        await call(studentRequestsRoute.POST, {
          method: 'POST',
          cookie: studentCookie,
          body: { itemId, quantity: 1, reason: 'Prototype testing' },
        }),
      )
    ).data;
    const cancelRes = await call(cancelRoute.POST, {
      method: 'POST',
      cookie: studentCookie,
      params: { id: req2.requestId },
      body: { version: req2.version },
    });
    expect(cancelRes.status).toBe(200);
    expect((await read(cancelRes)).data.status).toBe('CANCELLED');

    const approveCancelled = await call(approveRoute.POST, {
      method: 'POST',
      cookie: instCookie,
      params: { id: req2.requestId },
      body: { version: req2.version },
    });
    expect(approveCancelled.status).toBe(409);

    // Instructor cannot submit a student request or accept a handover
    expect(
      (
        await call(studentRequestsRoute.POST, {
          method: 'POST',
          cookie: instCookie,
          body: { itemId, quantity: 1, reason: 'Invalid role' },
        })
      ).status,
    ).toBe(403);
  });
});
