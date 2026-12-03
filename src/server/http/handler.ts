/**
 * The one wrapper every `/api/v1` route uses (SYSTEM_ARCHITECTURE §3, API_CONTRACTS §1–7). In order:
 *   request id → CSRF Origin check (non-GET) → session → AuthContext (from the database only)
 *   → "must change password" gate → path ids → query keys → body (JSON or multipart, size-limited)
 *   → the handler (which only calls an application service) → response envelope.
 * Handlers contain no business rules: permissions, lab scope, state rules, idempotency and transactions are
 * enforced in the services, so a direct API call gets exactly the same answers as the UI.
 */
import { randomUUID } from 'node:crypto';
import { ERROR_HTTP_STATUS, IDEMPOTENCY_HEADER, SESSION_COOKIE_NAME } from '@/contracts/api/common';
import type { AuthContext } from '@/contracts/auth/context';
import type { Permission } from '@/contracts/auth/permissions';
import { buildAuthContext, resolveSession, type ResolvedSession } from '@/server/auth/session';
import type { CommandResult } from '@/server/services';
import {
  ServiceError,
  safeErrorDetail,
  toApiError,
  type ApiErrorBody,
} from '@/server/services/shared/errors';
import { getHttpRuntime, type HttpRuntime } from '@/server/http/runtime';

export type RouteParams = Record<string, string | string[] | undefined>;
export interface RouteContext {
  params: Promise<RouteParams>;
}
export type RouteHandler = (request: Request, context: RouteContext) => Promise<Response>;

export interface ApiOptions {
  /** 'session' (default): a signed-in account is required. 'optional': used if present. 'public': ignored. */
  auth?: 'session' | 'optional' | 'public';
  /** Endpoints a person with a temporary password may still call (session, change password, sign-out). */
  allowWhileMustChangePassword?: boolean;
  /** Accepted query keys; anything else is refused with 422 (API_CONTRACTS §5). */
  query?: readonly string[];
  body?: 'none' | 'json' | 'multipart';
  /** Multipart size limit picker; default JSON limit from config. */
  maxBytes?: (config: HttpRuntime['config']) => number;
  /** Success status for `{ ok: true }` command results and plain data (default 200). */
  successStatus?: number;
  /**
   * Checked BEFORE the request body is read (security audit S4): the caller must hold at least one of these.
   * Services still check their own permissions; this only stops unauthorised callers from making the server
   * read and parse large bodies.
   */
  permission?: Permission | readonly Permission[];
}

export interface ApiRequest {
  request: Request;
  runtime: HttpRuntime;
  requestId: string;
  ctx: AuthContext;
  session: ResolvedSession | null;
  sessionToken: string | null;
  params: Record<string, string>;
  query: Record<string, string | string[]>;
  body: unknown;
  form: FormData | null;
  idempotencyKey: string;
  now: Date;
}

/** A handler returns a Response, a command result, plain data, or null (→ 404). */
export type ApiResult = Response | CommandResult<unknown> | { data: unknown } | null;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const BASE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
} as const;

export function jsonResponse(
  status: number,
  payload: unknown,
  requestId: string,
  extra?: HeadersInit,
) {
  const headers = new Headers({
    ...BASE_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
  });
  headers.set('X-Request-Id', requestId);
  if (extra) new Headers(extra).forEach((v, k) => headers.append(k, v));
  return new Response(status === 204 ? null : JSON.stringify(payload), { status, headers });
}

export function errorResponse(error: ApiErrorBody, extra?: HeadersInit) {
  return jsonResponse(ERROR_HTTP_STATUS[error.code], { error }, error.requestId, extra);
}

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k !== name) continue;
    try {
      return decodeURIComponent(v.join('='));
    } catch {
      return null; // malformed cookie value = no session (security audit S6)
    }
  }
  return null;
}

/**
 * The client IP for throttling, taken ONLY from entries appended by trusted proxies (security audit S3).
 * With N trusted hops the client is the N-th entry from the right of X-Forwarded-For. With 0, nothing a
 * client sends is trusted and null is returned.
 */
export function clientIp(request: Request, trustedProxyHops: number): string | null {
  if (trustedProxyHops <= 0) return null;
  const chain = (request.headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return chain.length >= trustedProxyHops ? (chain[chain.length - trustedProxyHops] ?? null) : null;
}

const tooLarge = () =>
  fail('PAYLOAD_TOO_LARGE', 'This request is too large.', 'Use a smaller file or fewer rows.');

/** Reads the body as a stream and stops as soon as it passes `limit` bytes (security audit S4). */
async function readLimited(request: Request, limit: number): Promise<Uint8Array> {
  const declared = request.headers.get('content-length');
  if (declared && Number(declared) > limit) throw tooLarge();
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel().catch(() => undefined);
      throw tooLarge();
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

export function sessionCookie(token: string, config: HttpRuntime['config']) {
  const maxAge = config.session.absoluteDays * 24 * 60 * 60;
  return `${SESSION_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${config.secureCookies ? '; Secure' : ''}`;
}

export function clearSessionCookie(config: HttpRuntime['config']) {
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${config.secureCookies ? '; Secure' : ''}`;
}

const fail = (code: ApiErrorBody['code'], message: string, action?: string) =>
  new ServiceError(code, message, action ? { action } : {});

/** Anonymous context for public endpoints (no permissions at all). */
const anonymous = (requestId: string): AuthContext => ({
  userId: '00000000-0000-0000-0000-000000000000',
  role: 'STUDENT',
  name: 'anonymous',
  sessionId: '',
  labScope: { kind: 'STUDENT_LAB', labId: null, labActive: false },
  permissions: new Set(),
  requestId,
});

async function readBody(request: Request, kind: ApiOptions['body'], limit: number) {
  if (kind === 'none' || kind === undefined) return { body: undefined, form: null };
  const type = request.headers.get('content-type') ?? '';
  if (kind === 'multipart') {
    if (!type.startsWith('multipart/form-data'))
      throw fail('UNSUPPORTED_MEDIA_TYPE', 'Send the file as a form upload (multipart/form-data).');
    // The form envelope (boundaries, other fields) gets 64 KB on top of the file limit.
    const bytes = await readLimited(request, limit + 64 * 1024);
    try {
      return {
        body: undefined,
        form: await new Response(bytes as BodyInit, {
          headers: { 'content-type': type },
        }).formData(),
      };
    } catch {
      throw fail('BAD_REQUEST', "The upload couldn't be read.", 'Choose the file again and retry.');
    }
  }
  const text = new TextDecoder().decode(await readLimited(request, limit));
  if (!text) return { body: undefined, form: null };
  if (!type.includes('application/json'))
    throw fail('UNSUPPORTED_MEDIA_TYPE', 'Send the request body as JSON.');
  try {
    return { body: JSON.parse(text) as unknown, form: null };
  } catch {
    throw fail('BAD_REQUEST', "The request body isn't valid JSON.");
  }
}

function toResponse(result: ApiResult, requestId: string, status: number): Response {
  if (result instanceof Response) return result;
  if (result === null) throw fail('NOT_FOUND', "We couldn't find what you asked for.");
  if ('ok' in result) {
    if (!result.ok) return errorResponse(result.error);
    return jsonResponse(
      status,
      { data: result.data },
      requestId,
      result.replayed ? { 'Idempotent-Replayed': 'true' } : undefined,
    );
  }
  return jsonResponse(status, result, requestId);
}

export function api(
  options: ApiOptions,
  handler: (req: ApiRequest) => Promise<ApiResult>,
): RouteHandler {
  return async (request, context) => {
    const requestId = randomUUID();
    let runtime: HttpRuntime | undefined;
    try {
      runtime = await getHttpRuntime();
      const { config, deps } = runtime;
      const now = deps.clock ? deps.clock() : new Date();
      const method = request.method.toUpperCase();

      // CSRF: every state-changing request must come from the app's own origin.
      if (method !== 'GET' && method !== 'HEAD') {
        const rawOrigin = request.headers.get('origin');
        let normalizedOrigin: string | null = null;
        if (rawOrigin) {
          try {
            normalizedOrigin = new URL(rawOrigin).origin;
          } catch {
            normalizedOrigin = null;
          }
        }
        if (!normalizedOrigin || normalizedOrigin !== config.appOrigin) {
          deps.log?.({
            level: 'info',
            event: 'csrf.rejected',
            requestId,
            detail: {
              receivedOrigin: rawOrigin ?? '(missing)',
              expectedOrigin: config.appOrigin,
              host: request.headers.get('host'),
              forwardedHost: request.headers.get('x-forwarded-host'),
              forwardedProto: request.headers.get('x-forwarded-proto'),
              secFetchSite: request.headers.get('sec-fetch-site'),
            },
          });
          throw fail('CSRF_REJECTED', 'This request came from another site, so it was refused.');
        }
      }

      // Session → AuthContext, from the database only.
      const auth = options.auth ?? 'session';
      const token = auth === 'public' ? null : readCookie(request, SESSION_COOKIE_NAME);
      const session = token ? await resolveSession(deps.db, token, now, config.session) : null;
      if (auth === 'session' && !session)
        return errorResponse(
          {
            code: 'UNAUTHENTICATED',
            message: 'Please sign in to continue.',
            action: 'Your session may have ended. Sign in again.',
            requestId,
          },
          token ? { 'Set-Cookie': clearSessionCookie(config) } : undefined,
        );
      if (session?.user.mustChangePassword && !options.allowWhileMustChangePassword)
        throw fail(
          'FORBIDDEN',
          'You need to set a new password first.',
          'Change your password, then try again.',
        );
      const ctx = session
        ? await buildAuthContext(deps.db, session.user, session.idHash, requestId)
        : anonymous(requestId);

      // Path ids are UUIDs; anything else can't exist.
      const raw = await context.params;
      const params: Record<string, string> = {};
      for (const [k, v] of Object.entries(raw ?? {})) {
        if (typeof v !== 'string' || !UUID_RE.test(v))
          throw fail('NOT_FOUND', "We couldn't find what you asked for.");
        params[k] = v;
      }

      // Query: only documented keys; repeated keys become arrays.
      const url = new URL(request.url);
      const query: Record<string, string | string[]> = {};
      for (const key of new Set(url.searchParams.keys())) {
        if (!options.query?.includes(key))
          throw new ServiceError('VALIDATION_FAILED', `Unknown filter "${key}".`, {
            fieldErrors: [{ path: key, message: 'Not a supported filter.' }],
          });
        const all = url.searchParams.getAll(key);
        query[key] = all.length > 1 ? all : all[0]!;
      }

      if (options.permission) {
        const needed = Array.isArray(options.permission)
          ? options.permission
          : [options.permission];
        if (!needed.some((p: Permission) => ctx.permissions.has(p)))
          throw fail('FORBIDDEN', "You don't have permission to do this.");
      }

      const limit = options.maxBytes ? options.maxBytes(config) : config.maxJsonBytes;
      const { body, form } = await readBody(request, options.body, limit);

      const result = await handler({
        request,
        runtime,
        requestId,
        ctx,
        session,
        sessionToken: token,
        params,
        query,
        body,
        form,
        idempotencyKey: request.headers.get(IDEMPOTENCY_HEADER) ?? '',
        now,
      });
      return toResponse(result, requestId, options.successStatus ?? 200);
    } catch (error) {
      const body = toApiError(error, requestId);
      if (body.code === 'INTERNAL')
        runtime?.deps.log?.({
          level: 'error',
          event: 'api.unhandled',
          requestId,
          detail: {
            path: new URL(request.url).pathname,
            ...safeErrorDetail(error),
          },
        });
      return errorResponse(body);
    }
  };
}
