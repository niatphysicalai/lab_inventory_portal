/** /api/v1/labs — see docs/api/ENDPOINTS.md. Thin route: all logic is in src/server/http and services. */
import { labs } from '@/server/http/endpoints';

export const runtime = 'nodejs';

export const GET = labs.list;
export const POST = labs.create;
