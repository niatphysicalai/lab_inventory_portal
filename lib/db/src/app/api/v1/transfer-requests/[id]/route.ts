/** /api/v1/transfer-requests/[id] — see docs/api/ENDPOINTS.md. Thin route: all logic is in src/server/http and services. */
import { transfers } from '@/server/http/endpoints';

export const runtime = 'nodejs';

export const GET = transfers.getRequest;
