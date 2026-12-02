/** /api/v1/items — see docs/api/ENDPOINTS.md. Thin route: all logic is in src/server/http and services. */
import { stock } from '@/server/http/endpoints';

export const runtime = 'nodejs';

export const POST = stock.createItem;
