/** /api/v1/checklist — see docs/api/ENDPOINTS.md. Thin route: all logic is in src/server/http and services. */
import { auditing } from '@/server/http/endpoints';

export const runtime = 'nodejs';

export const GET = auditing.getChecklist;
export const PUT = auditing.updateChecklist;
