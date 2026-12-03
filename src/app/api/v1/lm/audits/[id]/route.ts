/** /api/v1/lm/audits/[id] — one audit of the signed-in Lab Manager's lab. */
import { lmAuditing } from '@/server/http/endpoints-audit-lm';

export const runtime = 'nodejs';

export const GET = lmAuditing.audit;
