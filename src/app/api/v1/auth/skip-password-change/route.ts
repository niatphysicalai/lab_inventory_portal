/** /api/v1/auth/skip-password-change — allows keeping the initial password on first sign-in. */
import { auth } from '@/server/http/endpoints';

export const runtime = 'nodejs';

export const POST = auth.skipPasswordChange;
