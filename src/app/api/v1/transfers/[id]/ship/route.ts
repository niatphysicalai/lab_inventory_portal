/** /api/v1/transfers/[id]/ship — FR-11 T-13. Thin route: all logic is in src/server/http and services. */
import { lmTransfers } from '@/server/http/endpoints-movement-lm';

export const runtime = 'nodejs';

export const POST = lmTransfers.ship;
