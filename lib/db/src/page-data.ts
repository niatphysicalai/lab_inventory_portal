import { randomUUID } from 'node:crypto';
import { SESSION_COOKIE_NAME } from '@/contracts/api/common';
import { resolvePageAccess } from '@/server/auth/page-guard';
import { getHttpRuntime } from '@/server/http/runtime';
import { createServiceDataSource } from '@/data-access/service-source';
import { istDay } from '@/domain/time';
import { errorResponse, jsonResponse, readCookie } from '@/server/http/handler';
import { ServiceError, toApiError } from '@/server/services/shared/errors';

/** Explicit read-only allowlist; commands still use their original protected API endpoints. */
export const PAGE_READS = [
  'getHome', 'listLabs', 'listLabOptions', 'getLab', 'listStaff', 'getStaff',
  'listStock', 'getItem', 'listItemHistory', 'listLabHistory', 'listShipments',
  'getShipment', 'listTransferRequests', 'getTransferRequest', 'listProblems',
  'listAudits', 'getAudit', 'getChecklist', 'listDayEnd', 'getStudentLog',
] as const;

export async function pageData(request: Request): Promise<Response> {
  const requestId = randomUUID();
  try {
    const url = new URL(request.url);
    const method = url.searchParams.get('method') ?? '';
    if (!['getPageAccess', 'getCurrentUser', 'getSessionUser', 'requireCentralManager', ...PAGE_READS].includes(method))
      throw new ServiceError('NOT_FOUND', 'This page data is not available.');
    const runtime = await getHttpRuntime();
    const access = await resolvePageAccess(
      runtime.deps.db, readCookie(request, SESSION_COOKIE_NAME), 'CENTRAL_MANAGER',
      runtime.deps.clock?.() ?? new Date(), runtime.config.session,
    );
    // Never disclose the server AuthContext, permissions Set, or hashed session identifier.
    if (method === 'getPageAccess')
      return jsonResponse(200, { data: access.kind === 'sign-in'
        ? { kind: access.kind } : { kind: access.kind, user: access.user } }, requestId);
    if (method === 'getCurrentUser' || method === 'getSessionUser')
      return jsonResponse(200, { data: access.kind === 'sign-in' ? null : access.user }, requestId);
    if (access.kind !== 'allowed') {
      const redirect = access.kind === 'change-password' ? '/sign-in?reason=change-password'
        : access.kind === 'wrong-role' ? '/sign-in?reason=role' : '/sign-in';
      return jsonResponse(401, { redirect }, requestId);
    }
    if (method === 'requireCentralManager')
      return jsonResponse(200, { data: access.user }, requestId);
    let args: unknown;
    try { args = JSON.parse(url.searchParams.get('args') ?? '[]'); }
    catch { throw new ServiceError('BAD_REQUEST', 'Invalid page filters.'); }
    if (!Array.isArray(args) || args.length > 3)
      throw new ServiceError('BAD_REQUEST', 'Invalid page filters.');
    const source = createServiceDataSource(async () => ({ ctx: access.ctx, runtime }), () => istDay(new Date()));
    const read = source[method as typeof PAGE_READS[number]] as (...args: unknown[]) => Promise<unknown>;
    return jsonResponse(200, { data: await read(...args) }, requestId);
  } catch (error) {
    return errorResponse(toApiError(error, requestId));
  }
}
