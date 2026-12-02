/**
 * Page data access for the browser (Vite migration). Same function names the pages used under Next.js, but every
 * read goes through the read-only bridge `GET /api/v1/page-data?method=<name>&args=<JSON array>`.
 * The server answers {data}, {error:{message,code}} or {redirect:path}. Commands stay in `data-access/client.ts`.
 */
import type { AuthContext, SessionUser } from '@/contracts';
import { API_BASE_PATH } from '@/contracts/api/common';
import { istDay } from '@/domain/time';
import type { CentralManagerReads } from '@/data-access/types';
import { redirect } from '@/router';

export type PageAccess =
  | { kind: 'allowed'; ctx?: AuthContext; user: SessionUser }
  | { kind: 'sign-in' }
  | { kind: 'change-password'; user: SessionUser }
  | { kind: 'wrong-role'; user: SessionUser };

export class PageDataError extends Error {
  constructor(
    message: string,
    public readonly code: string | undefined,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'PageDataError';
  }
}

type Envelope<T> =
  | { data: T }
  | { error: { message: string; code?: string } }
  | { redirect: string };

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

async function call<T>(method: string, args: unknown[] = []): Promise<T> {
  const qs = new URLSearchParams({ method, args: JSON.stringify(args) });
  const res = await fetch(`${BASE}${API_BASE_PATH}/page-data?${qs.toString()}`, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  let body: Envelope<T>;
  try {
    body = (await res.json()) as Envelope<T>;
  } catch {
    throw new PageDataError('The server returned an unreadable response.', undefined, res.status);
  }
  if (body && typeof body === 'object') {
    if ('redirect' in body && typeof body.redirect === 'string') redirect(body.redirect);
    if ('error' in body && body.error) {
      throw new PageDataError(body.error.message, body.error.code, res.status);
    }
    if ('data' in body && res.ok) return body.data;
  }
  throw new PageDataError('The page data could not be loaded.', undefined, res.status);
}

/** Session check for the sign-in page. */
export function getPageAccess(): Promise<PageAccess> {
  return call<PageAccess>('getPageAccess');
}

/** The signed-in person (any role), or null. */
export function getCurrentUser(): Promise<SessionUser | null> {
  return call<SessionUser | null>('getCurrentUser');
}

/** Page guard for every /cm route; the server answers with a redirect when access is refused. */
export function requireCentralManager(): Promise<SessionUser> {
  return call<SessionUser>('requireCentralManager');
}

/** The read-only data source for Central Manager pages. */
export function getDataSource(): CentralManagerReads {
  return {
    getSessionUser: (token) => call('getSessionUser', [token ?? null]),
    getHome: () => call('getHome'),
    listLabs: (query) => call('listLabs', [query]),
    listLabOptions: () => call('listLabOptions'),
    getLab: (id) => call('getLab', [id]),
    listStaff: (query) => call('listStaff', [query]),
    getStaff: (id) => call('getStaff', [id]),
    listStock: (query) => call('listStock', [query]),
    getItem: (id) => call('getItem', [id]),
    listItemHistory: (id, query) => call('listItemHistory', [id, query]),
    listLabHistory: (labId, query) => call('listLabHistory', [labId, query]),
    listShipments: (query) => call('listShipments', [query]),
    getShipment: (id) => call('getShipment', [id]),
    listTransferRequests: (query) => call('listTransferRequests', [query]),
    getTransferRequest: (id) => call('getTransferRequest', [id]),
    listProblems: (query) => call('listProblems', [query]),
    listAudits: (query) => call('listAudits', [query]),
    getAudit: (id) => call('getAudit', [id]),
    getChecklist: (query) => call('getChecklist', [query]),
    listDayEnd: (query) => call('listDayEnd', [query]),
    getStudentLog: (id) => call('getStudentLog', [id]),
    today: () => istDay(new Date()),
  };
}
