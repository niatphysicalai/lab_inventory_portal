/** /api/v1/transfer-requests/[id]/decline — see docs/api/ENDPOINTS.md. Thin route: all logic is in src/server/http and services. */
import { transfers } from '@/server/http/endpoints';

export const runtime = 'nodejs';

export const POST = transfers.decline;
