/** /api/v1/lm/audits — Lab Manager audits (D-030). Thin route: logic is in services. */
import { lmAuditing } from '@/server/http/endpoints-audit-lm';

export const runtime = 'nodejs';

export const GET = lmAuditing.audits;
export const POST = lmAuditing.startAudit;
