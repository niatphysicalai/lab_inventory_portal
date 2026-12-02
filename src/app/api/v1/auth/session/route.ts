/** /api/v1/auth/session — see docs/api/ENDPOINTS.md. Thin route: all logic is in src/server/http and services. */
import { auth } from '@/server/http/endpoints';

export const runtime = 'nodejs';

export const GET = auth.session;
