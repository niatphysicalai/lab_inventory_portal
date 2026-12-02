/** /api/v1/labs/[id]/staff — see docs/api/ENDPOINTS.md. Thin route: all logic is in src/server/http and services. */
import { labs } from '@/server/http/endpoints';

export const runtime = 'nodejs';

export const PUT = labs.assignStaff;
