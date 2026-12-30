/** /api/v1/auth/recovery/request-otp — thin route forwarding to src/server/http/endpoints.ts. */
import { auth } from '@/server/http/endpoints';

export const runtime = 'nodejs';

export const POST = auth.recoveryRequestOtp;
