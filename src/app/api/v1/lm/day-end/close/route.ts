/** /api/v1/lm/day-end/close — close today (every item ticked). */
import { lmAuditing } from '@/server/http/endpoints-audit-lm';

export const runtime = 'nodejs';

export const POST = lmAuditing.closeDay;
