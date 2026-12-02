/** /api/v1/problems — see docs/api/ENDPOINTS.md. Thin route: all logic is in src/server/http and services. */
import { overview } from '@/server/http/endpoints';

export const runtime = 'nodejs';

export const GET = overview.problems;
