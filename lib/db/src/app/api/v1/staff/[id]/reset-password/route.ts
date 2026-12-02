/** /api/v1/staff/[id]/reset-password — see docs/api/ENDPOINTS.md. Thin route: all logic is in src/server/http and services. */
import { staff } from '@/server/http/endpoints';

export const runtime = 'nodejs';

export const POST = staff.resetPassword;
