/** /api/v1/photos — see docs/api/ENDPOINTS.md. Thin route: all logic is in src/server/http and services. */
import { photos } from '@/server/http/endpoints';

export const runtime = 'nodejs';

export const POST = photos.upload;
