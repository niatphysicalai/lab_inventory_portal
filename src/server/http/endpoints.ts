/**
 * `/api/v1` endpoints for the Central Manager milestone (docs/api/ENDPOINTS.md). Each handler only reads the
 * request and calls ONE application service; the route files under src/app/api/v1 re-export these.
 * Route names follow docs/architecture/API_CONTRACTS.md §9.
 */
import { LIST_KEYS } from '@/server/http/query-keys';
import { SESSION_COOKIE_NAME } from '@/contracts/api/common';
import {
  api,
  clientIp,
  clearSessionCookie,
  jsonResponse,
  readCookie,
  sessionCookie,
  type ApiRequest,
} from '@/server/http/handler';
import { changePassword, signIn, skipPasswordChange } from '@/server/auth/sign-in';
import { createOtpDeliveryProvider } from '@/server/auth/otp-delivery';
import {
  lookupRecoveryChannels,
  requestPasswordResetOtp,
  updateRecoveryContact,
  verifyPasswordResetOtp,
} from '@/server/auth/recovery';
import { destroySession, sessionUser } from '@/server/auth/session';
import { csvStockParser } from '@/server/import/stock-csv';
import {
  checklistService,
  labsService,
  monitoringService,
  peopleService,
  shipmentsService,
  stockService,
  transfersService,
} from '@/server/services';
import { photosService } from '@/server/services/photos/photos-service';
import { studentsService } from '@/server/services/people/students-service';
import { ServiceError } from '@/server/services/shared/errors';

const id = (r: ApiRequest, name = 'id') => r.params[name]!;
const data = (value: unknown) => ({ data: value });

/** Reads the uploaded file from a multipart form, enforcing the size limit. */
async function uploadedFile(r: ApiRequest, maxBytes: number) {
  const file = r.form?.get('file');
  if (!file || typeof file === 'string')
    throw new ServiceError('VALIDATION_FAILED', 'Choose a file to upload.', {
      fieldErrors: [{ path: 'file', message: 'Missing.' }],
    });
  if (file.size > maxBytes)
    throw new ServiceError('PAYLOAD_TOO_LARGE', 'This file is too large.', {
      action: `Use a file smaller than ${Math.floor(maxBytes / (1024 * 1024))} MB.`,
    });
  return { name: file.name, type: file.type, bytes: new Uint8Array(await file.arrayBuffer()) };
}

const formField = (r: ApiRequest, name: string) => {
  const v = r.form?.get(name);
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
};

/* ------------------------------ Auth (§9.1) ------------------------------ */

export const auth = {
  signIn: api({ auth: 'public', body: 'json' }, async (r) => {
    const { config, deps } = r.runtime;
    const previous = readCookie(r.request, SESSION_COOKIE_NAME);
    const result = await signIn(deps.db, r.body, {
      ip: clientIp(r.request, config.trustedProxyHops),
      userAgent: r.request.headers.get('user-agent'),
      now: r.now,
      policy: config.session,
    });
    if (previous) await destroySession(deps.db, previous); // rotate
    return jsonResponse(
      200,
      data({ user: result.user, mustChangePassword: result.mustChangePassword }),
      r.requestId,
      { 'Set-Cookie': sessionCookie(result.token, config) },
    );
  }),

  signOut: api({ auth: 'optional', allowWhileMustChangePassword: true }, async (r) => {
    await destroySession(r.runtime.deps.db, r.sessionToken);
    return jsonResponse(204, null, r.requestId, {
      'Set-Cookie': clearSessionCookie(r.runtime.config),
    });
  }),

  session: api({ allowWhileMustChangePassword: true }, async (r) =>
    data({
      user: sessionUser(r.session!.user),
      labScope: r.ctx.labScope,
      mustChangePassword: r.session!.user.mustChangePassword,
    }),
  ),

  changePassword: api({ body: 'json', allowWhileMustChangePassword: true }, async (r) => {
    await changePassword(r.runtime.deps.db, r.ctx.userId, r.sessionToken!, r.body, r.now);
    return jsonResponse(204, null, r.requestId);
  }),

  skipPasswordChange: api({ body: 'json', allowWhileMustChangePassword: true }, async (r) => {
    await skipPasswordChange(r.runtime.deps.db, r.ctx.userId, r.sessionToken, r.body);
    return jsonResponse(204, null, r.requestId);
  }),

  recoveryLookup: api({ auth: 'public', body: 'json' }, async (r) => {
    const { config, deps } = r.runtime;
    const result = await lookupRecoveryChannels(deps.db, r.body, {
      ip: clientIp(r.request, config.trustedProxyHops),
      now: r.now,
    });
    return data(result);
  }),

  recoveryRequestOtp: api({ auth: 'public', body: 'json' }, async (r) => {
    const { config, deps } = r.runtime;
    const delivery = r.runtime.otpDelivery ?? createOtpDeliveryProvider({ nodeEnv: 'test' });
    const result = await requestPasswordResetOtp(
      deps.db,
      r.body,
      { ip: clientIp(r.request, config.trustedProxyHops), now: r.now },
      delivery,
    );
    return data(result);
  }),

  recoveryVerifyOtp: api({ auth: 'public', body: 'json' }, async (r) => {
    const { config, deps } = r.runtime;
    const previous = readCookie(r.request, SESSION_COOKIE_NAME);
    const result = await verifyPasswordResetOtp(deps.db, r.body, {
      ip: clientIp(r.request, config.trustedProxyHops),
      userAgent: r.request.headers.get('user-agent'),
      now: r.now,
      policy: config.session,
    });
    if (previous) await destroySession(deps.db, previous);
    return jsonResponse(
      200,
      data({ user: result.user, mustChangePassword: result.mustChangePassword }),
      r.requestId,
      { 'Set-Cookie': sessionCookie(result.token, config) },
    );
  }),

  updateRecoveryContact: api({ body: 'json', allowWhileMustChangePassword: true }, async (r) => {
    const user = await updateRecoveryContact(r.runtime.deps.db, r.ctx.userId, r.body);
    return data({ user });
  }),
};

/* ------------------------------ Home, problems, student log (§9.10) ------------------------------ */

export const overview = {
  home: api({}, async (r) => data(await monitoringService.home(r.runtime.deps, r.ctx))),
  problems: api({ query: [...LIST_KEYS, 'labId', 'source'] }, async (r) =>
    monitoringService.problems(r.runtime.deps, r.ctx, r.query),
  ),
  studentLog: api({}, async (r) => {
    const log = await monitoringService.studentLog(r.runtime.deps, r.ctx, id(r));
    return log ? data(log) : null;
  }),
  stockOverview: api({}, async (r) =>
    data(await monitoringService.stockOverview(r.runtime.deps, r.ctx)),
  ),
};

/* ------------------------------ Labs (§9.2) ------------------------------ */

export const labs = {
  list: api({ query: [...LIST_KEYS, 'lifecycle'] }, async (r) =>
    labsService.list(r.runtime.deps, r.ctx, r.query),
  ),
  create: api({ body: 'json', successStatus: 201 }, async (r) =>
    labsService.create(r.runtime.deps, r.ctx, r.body, r.idempotencyKey),
  ),
  options: api({}, async (r) => data(await labsService.options(r.runtime.deps, r.ctx))),
  get: api({}, async (r) => {
    const lab = await labsService.get(r.runtime.deps, r.ctx, id(r));
    return lab ? data(lab) : null;
  }),
  update: api({ body: 'json' }, async (r) =>
    labsService.update(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
  assignStaff: api({ body: 'json' }, async (r) =>
    labsService.assignStaff(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
  deactivate: api({ body: 'json' }, async (r) =>
    labsService.beginDeactivation(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
  reactivate: api({ body: 'json' }, async (r) =>
    labsService.reactivate(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
  closing: api({}, async (r) => {
    const progress = await labsService.closingProgress(r.runtime.deps, r.ctx, id(r));
    return progress ? data(progress) : null;
  }),
};

/* ------------------------------ Staff (§9.3) ------------------------------ */

export const staff = {
  list: api({ query: [...LIST_KEYS, 'role', 'status'] }, async (r) =>
    peopleService.list(r.runtime.deps, r.ctx, r.query),
  ),
  create: api({ body: 'json', successStatus: 201 }, async (r) =>
    peopleService.create(r.runtime.deps, r.ctx, r.body, r.idempotencyKey),
  ),
  get: api({}, async (r) => {
    const person = await peopleService.get(r.runtime.deps, r.ctx, id(r));
    return person ? data(person) : null;
  }),
  update: api({ body: 'json' }, async (r) =>
    peopleService.update(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
  deactivate: api({ body: 'json' }, async (r) =>
    peopleService.deactivate(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
  resetPassword: api({ body: 'json' }, async (r) =>
    peopleService.resetPassword(r.runtime.deps, r.ctx, id(r), r.body ?? {}, r.idempotencyKey),
  ),
  /** Contract body `{ toUserId; expectedVersion }` → replace the person on their labs (Q-12 decision). */
  reassign: api({ body: 'json' }, async (r) => {
    const b = (r.body ?? {}) as { toUserId?: unknown; expectedVersion?: unknown };
    return peopleService.replace(
      r.runtime.deps,
      r.ctx,
      id(r),
      { expectedVersion: b.expectedVersion, replacementId: b.toUserId },
      r.idempotencyKey,
    );
  }),
};

/* ------------------------------ Students (CM management) ------------------------------ */

export const students = {
  list: api({ query: [...LIST_KEYS, 'labId', 'status'] }, async (r) =>
    studentsService.list(r.runtime.deps, r.ctx, r.query),
  ),
  create: api({ body: 'json', successStatus: 201 }, async (r) =>
    studentsService.create(r.runtime.deps, r.ctx, r.body, r.idempotencyKey),
  ),
  bulkImport: api({ body: 'json', successStatus: 201 }, async (r) =>
    studentsService.bulkImport(r.runtime.deps, r.ctx, r.body, r.idempotencyKey),
  ),
  resetPassword: api({ body: 'json' }, async (r) =>
    studentsService.resetPassword(r.runtime.deps, r.ctx, id(r), r.body ?? {}, r.idempotencyKey),
  ),
  deactivate: api({ body: 'json' }, async (r) =>
    studentsService.deactivate(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
};

/* ------------------------------ Stock and items (§9.4) ------------------------------ */

export const stock = {
  list: api({ query: [...LIST_KEYS, 'labId', 'status', 'holderId', 'central'] }, async (r) =>
    stockService.list(r.runtime.deps, r.ctx, r.query),
  ),
  /** FR-06: CSV upload, saved only if every row is valid (all-or-nothing). */
  import: api(
    {
      body: 'multipart',
      maxBytes: (c) => c.maxImportBytes,
      successStatus: 201,
      permission: 'stock.import',
    },
    async (r) => {
      const file = await uploadedFile(r, r.runtime.config.maxImportBytes);
      const rows = csvStockParser.parse(file);
      const destinationLabId = formField(r, 'destinationLabId');
      return stockService.importStock(
        r.runtime.deps,
        r.ctx,
        { rows, ...(destinationLabId ? { destinationLabId } : {}) },
        r.idempotencyKey,
      );
    },
  ),
  /** CA-10 dry run: the same checks, nothing saved. */
  previewImport: api(
    { body: 'multipart', maxBytes: (c) => c.maxImportBytes, permission: 'stock.import' },
    async (r) => {
      const file = await uploadedFile(r, r.runtime.config.maxImportBytes);
      const result = await stockService.previewImport(r.runtime.deps, r.ctx, {
        rows: csvStockParser.parse(file),
      });
      return result.ok
        ? { ok: true, data: { fileName: file.name, ...result.data }, replayed: false }
        : result;
    },
  ),
  createItem: api({ body: 'json', successStatus: 201 }, async (r) =>
    stockService.createItem(r.runtime.deps, r.ctx, r.body, r.idempotencyKey),
  ),
  getItem: api({}, async (r) => {
    const item = await stockService.get(r.runtime.deps, r.ctx, id(r));
    return item ? data(item) : null;
  }),
  /** FR-07 correction: descriptive fields only (Q-07); never quantity, status, holder or lab. */
  correctItem: api({ body: 'json' }, async (r) =>
    stockService.correct(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
  /** FR-20. `grouped=true` → one expandable entry per action (Q-22 decision). */
  itemHistory: api({ query: ['page', 'pageSize', 'grouped'] }, async (r) => {
    const { grouped, ...paging } = r.query;
    if (grouped !== undefined && grouped !== 'true' && grouped !== 'false')
      throw new ServiceError('VALIDATION_FAILED', 'grouped must be true or false.');
    return grouped === 'true'
      ? stockService.historyEntries(r.runtime.deps, r.ctx, id(r), paging)
      : stockService.historyLines(r.runtime.deps, r.ctx, id(r), paging);
  }),
};

/* ------------------------------ Shipments and receiving (§9.5, §9.6) ------------------------------ */

export const shipments = {
  list: api({ query: [...LIST_KEYS, 'kind', 'state', 'labId', 'direction'] }, async (r) =>
    shipmentsService.list(r.runtime.deps, r.ctx, r.query),
  ),
  create: api({ body: 'json', successStatus: 201 }, async (r) =>
    shipmentsService.create(r.runtime.deps, r.ctx, r.body, r.idempotencyKey),
  ),
  get: api({}, async (r) => {
    const s = await shipmentsService.get(r.runtime.deps, r.ctx, id(r));
    return s ? data(s) : null;
  }),
  /** Shared receipt: hand-backs by the CM now; Lab Associate receipt screens arrive in M3. */
  receive: api({ body: 'json', permission: ['shipment.receive', 'handback.receive'] }, async (r) =>
    shipmentsService.receive(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
};

/* ------------------------------ Transfers (§9.7) ------------------------------ */

export const transfers = {
  listRequests: api({ query: [...LIST_KEYS, 'state', 'labId'] }, async (r) =>
    transfersService.listRequests(r.runtime.deps, r.ctx, r.query),
  ),
  getRequest: api({}, async (r) => {
    const req = await transfersService.getRequest(r.runtime.deps, r.ctx, id(r));
    return req ? data(req) : null;
  }),
  decline: api({ body: 'json' }, async (r) =>
    transfersService.decline(r.runtime.deps, r.ctx, id(r), r.body, r.idempotencyKey),
  ),
  start: api({ body: 'json', successStatus: 201 }, async (r) =>
    transfersService.start(r.runtime.deps, r.ctx, r.body, r.idempotencyKey),
  ),
};

/* ------------------------------ Audits, checklist, day-end (§9.9) ------------------------------ */

export const auditing = {
  audits: api({ query: [...LIST_KEYS, 'labId', 'date', 'from', 'to'] }, async (r) =>
    monitoringService.audits(r.runtime.deps, r.ctx, r.query),
  ),
  audit: api({}, async (r) => {
    const a = await monitoringService.audit(r.runtime.deps, r.ctx, id(r));
    return a ? data(a) : null;
  }),
  getChecklist: api({ query: ['day'] }, async (r) => {
    const v = await checklistService.get(r.runtime.deps, r.ctx, r.query);
    return v ? data(v) : null;
  }),
  updateChecklist: api({ body: 'json' }, async (r) =>
    checklistService.update(r.runtime.deps, r.ctx, r.body, r.idempotencyKey),
  ),
  dayEnd: api({ query: ['day', 'labId'] }, async (r) =>
    data(await monitoringService.dayEnd(r.runtime.deps, r.ctx, r.query)),
  ),
};

/* ------------------------------ Photos (§9.11) ------------------------------ */

export const photos = {
  upload: api(
    {
      body: 'multipart',
      maxBytes: (c) => c.maxPhotoBytes,
      successStatus: 201,
      permission: 'photo.upload',
    },
    async (r) => {
      const file = await uploadedFile(r, r.runtime.config.maxPhotoBytes);
      return data(
        await photosService.upload(r.runtime.deps, r.ctx, r.runtime.photoStore, {
          bytes: file.bytes,
          fields: { step: formField(r, 'step') },
          maxBytes: r.runtime.config.maxPhotoBytes,
        }),
      );
    },
  ),
  get: api({}, async (r) => {
    const photo = await photosService.get(r.runtime.deps, r.ctx, r.runtime.photoStore, id(r));
    if (!photo) return null;
    return new Response(photo.bytes as BodyInit, {
      status: 200,
      headers: {
        'Content-Type': photo.contentType,
        'Cache-Control': 'private, no-store', // not kept after sign-out on shared computers (S8)
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'",
        'X-Request-Id': r.requestId,
      },
    });
  }),
};
