/** /api/v1/lm/day-end — today's day-end checklist for the signed-in Lab Manager's lab. */
import { lmAuditing } from '@/server/http/endpoints-audit-lm';

export const runtime = 'nodejs';

export const GET = lmAuditing.dayEnd;
