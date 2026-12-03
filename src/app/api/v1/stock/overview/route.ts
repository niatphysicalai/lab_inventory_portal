/** /api/v1/stock/overview — see docs/api/ENDPOINTS.md. Thin route: all logic is in src/server/http and services. */
import { overview } from '@/server/http/endpoints';

export const runtime = 'nodejs';

export const GET = overview.stockOverview;
