/** /api/v1/staff — see docs/api/ENDPOINTS.md. Thin route: all logic is in src/server/http and services. */
import { staff } from '@/server/http/endpoints';

export const runtime = 'nodejs';

export const GET = staff.list;
export const POST = staff.create;
