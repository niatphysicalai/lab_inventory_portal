/** /api/v1/lm/closing — what a Closing lab still has to do. */
import { lmAuditing } from '@/server/http/endpoints-audit-lm';

export const runtime = 'nodejs';

export const GET = lmAuditing.closing;
