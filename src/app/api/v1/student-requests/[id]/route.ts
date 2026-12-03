/** /api/v1/student-requests/[id] — see src/server/http/endpoints-borrowing.ts. Thin route: all logic is in src/server/http and services. */
import { borrowing } from '@/server/http/endpoints-borrowing';

export const runtime = 'nodejs';

export const GET = borrowing.get;
