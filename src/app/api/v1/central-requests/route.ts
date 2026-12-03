/** /api/v1/central-requests — D-030. Thin route: all logic is in src/server/http and services. */
import { centralRequests } from '@/server/http/endpoints-movement-lm';

export const runtime = 'nodejs';

export const GET = centralRequests.list;
export const POST = centralRequests.create;
