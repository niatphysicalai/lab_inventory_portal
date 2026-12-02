/** /api/v1/shipments — see docs/api/ENDPOINTS.md. Thin route: all logic is in src/server/http and services. */
import { shipments } from '@/server/http/endpoints';

export const runtime = 'nodejs';

export const GET = shipments.list;
export const POST = shipments.create;
