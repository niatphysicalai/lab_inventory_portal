/** /api/v1/auth/recovery/contact — thin route forwarding to src/server/http/endpoints.ts. */
import { auth } from '@/server/http/endpoints';

export const runtime = 'nodejs';

export const PATCH = auth.updateRecoveryContact;
