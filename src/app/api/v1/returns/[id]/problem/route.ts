/** /api/v1/returns/[id]/problem (id = student request) — see src/server/http/endpoints-borrowing.ts. Thin route. */
import { borrowing } from '@/server/http/endpoints-borrowing';

export const runtime = 'nodejs';

export const POST = borrowing.recordReturnProblem;
