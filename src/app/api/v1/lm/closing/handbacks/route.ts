/** /api/v1/lm/closing/handbacks — send In lab stock of a Closing lab back to the Central Manager. */
import { lmAuditing } from '@/server/http/endpoints-audit-lm';

export const runtime = 'nodejs';

export const POST = lmAuditing.shipHandback;
