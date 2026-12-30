/**
 * What API handlers need at request time: service deps (db, clock, log), configuration and photo storage.
 * Built lazily on the first request (never at import or build time). Tests install a PGlite runtime with
 * `setHttpRuntimeForTests`; production reads the validated environment (src/server/config/env.ts).
 */
import type { ServiceDeps } from '@/server/services';
import type { SessionPolicy } from '@/server/auth/session';
import { createOtpDeliveryProvider, type OtpDeliveryProvider } from '@/server/auth/otp-delivery';
import { ServiceError } from '@/server/services/shared/errors';
import { createLocalPhotoStore, type PhotoStore } from '@/server/storage/photo-store';
import { connectAppStoragePhotoStore } from '@/server/storage/replit-photo-store';

export interface HttpConfig {
  /** Expected `Origin` of every state-changing request (CSRF, AUTHENTICATION.md §3). */
  appOrigin: string;
  /** `Secure` cookie flag: on whenever the app is served over https. */
  secureCookies: boolean;
  session: SessionPolicy;
  maxPhotoBytes: number;
  maxImportBytes: number;
  maxJsonBytes: number;
  /** Proxies whose X-Forwarded-For entries are trusted (0 = none). */
  trustedProxyHops: number;
}

export interface HttpRuntime {
  deps: ServiceDeps;
  config: HttpConfig;
  photoStore: PhotoStore;
  otpDelivery?: OtpDeliveryProvider;
}

let override: HttpRuntime | null = null;
let production: Promise<HttpRuntime> | undefined;

/** Test hook. Production code never calls this. */
export function setHttpRuntimeForTests(runtime: HttpRuntime | null) {
  override = runtime;
}

/** Used only if no driver is configured (the environment check normally prevents this); refuses clearly. */
const notConfiguredStore: PhotoStore = {
  put() {
    throw new ServiceError(
      'INTERNAL',
      'Photo storage is not set up yet, so photos cannot be saved.',
      {
        action: 'Tell the Central Manager. Nothing was saved.',
      },
    );
  },
  get() {
    throw new ServiceError('INTERNAL', 'Photo storage is not set up yet.');
  },
};

export async function getHttpRuntime(): Promise<HttpRuntime> {
  if (override) return override;
  production ??= (async () => {
    // Imported lazily: these modules are server-only and connect on first use.
    const { getEnv } = await import('@/server/config/env');
    const { getDb } = await import('@/server/db/client');
    const env = getEnv();
    return {
      deps: {
        db: getDb(),
        log: (event) => console.log(JSON.stringify({ ...event, at: new Date().toISOString() })),
      },
      config: {
        appOrigin: new URL(env.APP_ORIGIN).origin,
        secureCookies: env.APP_ORIGIN.startsWith('https://'),
        session: { idleHours: env.SESSION_IDLE_HOURS, absoluteDays: env.SESSION_ABSOLUTE_DAYS },
        maxPhotoBytes: env.MAX_PHOTO_BYTES,
        maxImportBytes: env.MAX_IMPORT_BYTES,
        maxJsonBytes: 1024 * 1024,
        trustedProxyHops: env.TRUSTED_PROXY_HOPS,
      },
      photoStore:
        env.PHOTO_STORAGE_DRIVER === 'replit'
          ? await connectAppStoragePhotoStore(env.REPLIT_OBJECT_STORAGE_BUCKET_ID)
          : env.PHOTO_STORAGE_DRIVER === 'local' && env.LOCAL_PHOTO_DIR
            ? createLocalPhotoStore(env.LOCAL_PHOTO_DIR)
            : notConfiguredStore,
      otpDelivery: createOtpDeliveryProvider({
        nodeEnv: env.NODE_ENV,
        resendApiKey: env.RESEND_API_KEY,
        emailFrom: env.OTP_EMAIL_FROM,
        emailWebhookUrl: env.OTP_EMAIL_WEBHOOK_URL,
        twilioAccountSid: env.TWILIO_ACCOUNT_SID,
        twilioAuthToken: env.TWILIO_AUTH_TOKEN,
        twilioFromNumber: env.TWILIO_FROM_NUMBER,
        smsWebhookUrl: env.OTP_SMS_WEBHOOK_URL,
        webhookSecret: env.OTP_WEBHOOK_SECRET,
      }),
    };
  })();
  return production;
}
