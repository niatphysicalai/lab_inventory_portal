/**
 * The ONLY module client components import commands from (integration phase, 2026-12-02).
 * Every command is an HTTP call to `/api/v1` (D-008), with the same function signatures the screens used
 * during the mock phase, so the approved UI is unchanged. The temporary server-action transport (D-022) is gone.
 * - Idempotency: the caller's key (one per user intent, `useCommand`) goes in `Idempotency-Key`.
 * - Errors: the API's plain-language envelope is returned as-is for the screen to show.
 * - A network failure throws; `useCommand` keeps the key so a retry replays instead of repeating.
 * - 401 (session ended) sends the person to sign-in. Nothing is stored in browser storage.
 */
import type {
  AssignLabStaffRequest,
  ChecklistVersion,
  CreateItemRequest,
  CreateLabRequest,
  CreateShipmentRequest,
  CreateStaffRequest,
  CreateStaffResponse,
  DeactivateStaffRequest,
  DeclineTransferRequestRequest,
  ImportResult,
  Item,
  Lab,
  LabLifecycleCommand,
  OtpChannel,
  PhotoUploadResponse,
  ReceiveShipmentRequest,
  RecoveryLookupResponse,
  RequestOtpResponse,
  SessionUser,
  Shipment,
  StaffSummary,
  StartTransferRequest,
  StockRow,
  TransferRequest,
  UpdateChecklistRequest,
  UpdateLabRequest,
  UpdateStaffRequest,
  UUID,
} from '@/contracts';
import { API_BASE_PATH, IDEMPOTENCY_HEADER } from '@/contracts/api/common';
import type {
  CommandResult,
  CorrectItemRequest,
  ImportPreview,
  ReceiveResult,
} from '@/data-access/views';

type Body = { json?: unknown; form?: FormData };

/** Shared command sender for every role's browser commands (D-030: Lab Manager client modules use it too). */
export async function send<T>(
  method: string,
  path: string,
  body: Body = {},
  key?: string,
): Promise<CommandResult<T>> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (key) headers[IDEMPOTENCY_HEADER] = key;
  let payload: BodyInit | undefined;
  if (body.form) payload = body.form;
  else if (body.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body.json);
  }
  const res = await fetch(`${API_BASE_PATH}${path}`, {
    method,
    headers,
    body: payload,
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (res.status === 204) return { ok: true, data: undefined as T };
  let parsed: { data?: T; error?: Extract<CommandResult<T>, { ok: false }>['error'] };
  try {
    parsed = await res.json();
  } catch {
    return {
      ok: false,
      error: {
        code: 'INTERNAL',
        message: 'Something went wrong and nothing was changed.',
        action: 'Try again. If it keeps happening, tell the Central Manager.',
        requestId: res.headers.get('x-request-id') ?? 'client',
      },
    };
  }
  if (res.ok) return { ok: true, data: parsed.data as T };
  if (res.status === 401 && !path.startsWith('/auth/') && typeof window !== 'undefined')
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload drops cached screens of an ended session
    window.location.assign('/sign-in');
  return { ok: false, error: parsed.error! };
}

const csvForm = (
  file: { name: string; text: string },
  extra: Record<string, string | undefined> = {},
) => {
  const form = new FormData();
  form.append('file', new File([file.text], file.name, { type: 'text/csv' }));
  for (const [k, v] of Object.entries(extra)) if (v) form.append(k, v);
  return form;
};

/* ---------------- Authentication ---------------- */

export async function signIn(niatId: string, password: string) {
  return send<{ user: SessionUser; mustChangePassword: boolean }>('POST', '/auth/sign-in', {
    json: { niatId, password },
  });
}

export async function changePassword(
  currentPasswordOrPayload:
    | string
    | {
        currentPassword?: string;
        newPassword: string;
        email?: string | null;
        phone?: string | null;
      },
  newPassword?: string,
) {
  const payload =
    typeof currentPasswordOrPayload === 'string'
      ? { currentPassword: currentPasswordOrPayload, newPassword: newPassword ?? '' }
      : currentPasswordOrPayload;
  return send<void>('POST', '/auth/change-password', { json: payload });
}

export async function skipPasswordChange(contact?: {
  email?: string | null;
  phone?: string | null;
}) {
  return send<void>('POST', '/auth/skip-password-change', contact ? { json: contact } : undefined);
}

export async function getSession() {
  return send<{ user: SessionUser; mustChangePassword: boolean }>('GET', '/auth/session');
}

export async function updateRecoveryContact(contact: {
  email?: string | null;
  phone?: string | null;
}) {
  return send<{ user: SessionUser }>('PATCH', '/auth/recovery/contact', { json: contact });
}

export async function lookupRecoveryChannels(niatId: string) {
  return send<RecoveryLookupResponse>('POST', '/auth/recovery/lookup', { json: { niatId } });
}

export async function requestRecoveryOtp(niatId: string, channel: OtpChannel) {
  return send<RequestOtpResponse>('POST', '/auth/recovery/request-otp', {
    json: { niatId, channel },
  });
}

export async function verifyRecoveryOtp(niatId: string, code: string) {
  return send<{ user: SessionUser; mustChangePassword: boolean }>(
    'POST',
    '/auth/recovery/verify-otp',
    { json: { niatId, code } },
  );
}

export async function signOut() {
  try {
    await send<void>('POST', '/auth/sign-out');
  } finally {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload clears every cached screen after sign-out
    window.location.assign('/sign-in');
  }
}

/* ---------------- Header search (read) ---------------- */

export async function searchItems(q: string): Promise<StockRow[]> {
  const trimmed = q.trim();
  if (trimmed.length < 2) return [];
  const res = await fetch(
    `${API_BASE_PATH}/stock?${new URLSearchParams({ q: trimmed, page: '1', pageSize: '6' })}`,
    { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } },
  );
  if (!res.ok) return [];
  return ((await res.json()) as { data: StockRow[] }).data;
}

/* ---------------- Labs ---------------- */

export const createLab = (input: CreateLabRequest, key: string) =>
  send<Lab>('POST', '/labs', { json: input }, key);
export const updateLab = (id: UUID, input: UpdateLabRequest, key: string) =>
  send<Lab>('PATCH', `/labs/${id}`, { json: input }, key);
export const assignLabStaff = (id: UUID, input: AssignLabStaffRequest, key: string) =>
  send<Lab>('PUT', `/labs/${id}/staff`, { json: input }, key);
export const deactivateLab = (id: UUID, input: LabLifecycleCommand, key: string) =>
  send<Lab>('POST', `/labs/${id}/deactivate`, { json: input }, key);
export const reactivateLab = (id: UUID, input: LabLifecycleCommand, key: string) =>
  send<Lab>('POST', `/labs/${id}/reactivate`, { json: input }, key);

/* ---------------- People ---------------- */

export const createStaff = (input: CreateStaffRequest, key: string) =>
  send<CreateStaffResponse>('POST', '/staff', { json: input }, key);
export const updateStaff = (id: UUID, input: UpdateStaffRequest, key: string) =>
  send<StaffSummary>('PATCH', `/staff/${id}`, { json: input }, key);
export const deactivateStaff = (id: UUID, input: DeactivateStaffRequest, key: string) =>
  send<StaffSummary>('POST', `/staff/${id}/deactivate`, { json: input }, key);
export const resetStaffPassword = (id: UUID, key: string) =>
  send<{ temporaryPassword?: string }>('POST', `/staff/${id}/reset-password`, { json: {} }, key);

/* ---------------- Students (CM management) ---------------- */

export const createStudent = (
  input: { name: string; niatId: string; labId: UUID; email?: string | null },
  key: string,
) =>
  send<{
    student: {
      id: UUID;
      name: string;
      niatId: string;
      email: string | null;
      collegeName: string | null;
      lab: { id: UUID; name: string } | null;
      status: 'ACTIVE' | 'DEACTIVATED';
      version: number;
    };
    initialPassword: string;
  }>('POST', '/students', { json: input }, key);

export const bulkImportStudents = (
  rows: { name: string; niatId: string; campus: string; email?: string | null }[],
  key: string,
) =>
  send<{ created: number; skipped: number }>('POST', '/students/import', { json: { rows } }, key);

export const resetStudentPassword = (id: UUID, key: string) =>
  send<{ temporaryPassword: string }>('POST', `/students/${id}/reset-password`, { json: {} }, key);

export const deactivateStudent = (id: UUID, expectedVersion: number, key: string) =>
  send<{ id: UUID; status: 'ACTIVE' | 'DEACTIVATED'; version: number }>(
    'POST',
    `/students/${id}/deactivate`,
    { json: { expectedVersion } },
    key,
  );

/* ---------------- Problems resolution ---------------- */

export const resolveProblem = (
  problemId: UUID,
  input: { resolutionKind: 'REPAIRED' | 'WRITTEN_OFF' | 'DISMISSED'; note: string },
  key: string,
) =>
  send<{ problemId: UUID; resolutionKind: 'REPAIRED' | 'WRITTEN_OFF' | 'DISMISSED' }>(
    'POST',
    `/problems/${problemId}/resolve`,
    { json: input },
    key,
  );

/* ---------------- Stock ---------------- */

export const previewStockImport = (file: { name: string; text: string }, key: string) =>
  send<ImportPreview>('POST', '/stock/imports/preview', { form: csvForm(file) }, key);
export const importStock = (
  file: { name: string; text: string },
  destinationLabId: UUID | undefined,
  key: string,
) =>
  send<ImportResult>('POST', '/stock/imports', { form: csvForm(file, { destinationLabId }) }, key);
export const createItem = (input: CreateItemRequest, key: string) =>
  send<Item & { shipmentId?: UUID }>('POST', '/items', { json: input }, key);
export const correctItem = (id: UUID, input: CorrectItemRequest, key: string) =>
  send<Item>('PATCH', `/items/${id}`, { json: input }, key);

/* ---------------- Movement ---------------- */

export const createShipment = (input: CreateShipmentRequest, key: string) =>
  send<Shipment>('POST', '/shipments', { json: input }, key);
export const receiveShipment = (id: UUID, input: ReceiveShipmentRequest, key: string) =>
  send<ReceiveResult>('POST', `/shipments/${id}/receive`, { json: input }, key);
export const declineTransferRequest = (
  id: UUID,
  input: DeclineTransferRequestRequest,
  key: string,
) => send<TransferRequest>('POST', `/transfer-requests/${id}/decline`, { json: input }, key);
/**
 * The service also accepts the request's version when a transfer fulfils a Lab Associate's request, so a
 * request changed or decided since it was read is refused (first decision wins).
 */
export const startTransfer = (
  input: StartTransferRequest & { transferRequestVersion?: number },
  key: string,
) => send<Shipment>('POST', '/transfers', { json: input }, key);

/* ---------------- Checklist and photos ---------------- */

export const updateChecklist = (input: UpdateChecklistRequest, key: string) =>
  send<ChecklistVersion>('PUT', '/checklist', { json: input }, key);

/** Uploads the actual image (multipart); the server checks its real type and size. */
export const uploadPhoto = (file: File, key: string) => {
  const form = new FormData();
  form.append('file', file);
  form.append('step', 'FLAG');
  return send<PhotoUploadResponse>('POST', '/photos', { form }, key);
};

/* ---------------- Central Manager requests to campuses (D-030, agent3-movement) ---------------- */

export interface CreateCentralRequestBody {
  labId: UUID;
  lines: { itemId: UUID; quantity: number }[];
  reason: string;
  instructions?: string;
}

/** Ask a campus for items to come to the Central Store. Asking moves nothing. */
export const createCentralRequest = (body: CreateCentralRequestBody, key: string) =>
  send<{ id: UUID; labId: UUID; state: 'WAITING'; version: number }>(
    'POST',
    '/central-requests',
    { json: body },
    key,
  );

/* ---------------- Student issue escalations to Central Manager ---------------- */

export interface CreateStudentIssueBody {
  category: 'LAB_MANAGER' | 'INSTRUCTOR' | 'LAB_FACILITIES';
  subject?: string;
  description: string;
}

export const createStudentIssue = (body: CreateStudentIssueBody, key: string) =>
  send<{ submitted: true }>('POST', '/student-issues', { json: body }, key);

export interface VerifyStudentIssueBody {
  status: 'VERIFIED' | 'RESOLVED';
  note: string;
}

export const verifyStudentIssue = (id: UUID, body: VerifyStudentIssueBody, key: string) =>
  send<{ id: UUID; status: string; verifiedAt: string | null; verificationNote: string | null }>(
    'POST',
    `/student-issues/${encodeURIComponent(id)}/verify`,
    { json: body },
    key,
  );
