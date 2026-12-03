/** /api/v1/lm/transfer-requests — FR-10 (Lab Manager asks for items). Thin route: all logic is in services. */
import { lmTransfers } from '@/server/http/endpoints-movement-lm';

export const runtime = 'nodejs';

export const POST = lmTransfers.createRequest;
