import 'server-only';
import { z } from 'zod';

/**
 * Environment configuration, validated once at first use (DEPLOYMENT_ARCHITECTURE.md §3).
 * Fails fast on missing or unsafe values. Secrets have no defaults.
 */
const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    APP_ORIGIN: z.url(),
    SESSION_IDLE_HOURS: z.coerce.number().int().positive().default(12),
    SESSION_ABSOLUTE_DAYS: z.coerce.number().int().positive().default(7),
    PHOTO_STORAGE_DRIVER: z.enum(['local', 'replit', 's3']),
    LOCAL_PHOTO_DIR: z.string().optional(),
    /** Replit App Storage bucket id. Optional: without it the Replit App's default bucket is used. */
    REPLIT_OBJECT_STORAGE_BUCKET_ID: z.string().optional(),
    MAX_PHOTO_BYTES: z.coerce
      .number()
      .int()
      .positive()
      .default(10 * 1024 * 1024),
    MAX_IMPORT_BYTES: z.coerce
      .number()
      .int()
      .positive()
      .default(5 * 1024 * 1024),
    APP_TIMEZONE: z.string().default('Asia/Kolkata'),
    /**
     * Number of reverse proxies in front of the app that append to X-Forwarded-For (to be confirmed for Replit before deploying).
     * 0 (default) = trust no client IP header; per-IP sign-in limits are then not applied (security audit S3).
     */
    TRUSTED_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
    /** Optional OTP email / SMS delivery providers (falls back to dev console outside production). */
    RESEND_API_KEY: z.string().optional(),
    OTP_EMAIL_FROM: z.string().optional(),
    OTP_EMAIL_WEBHOOK_URL: z.string().optional(),
    TWILIO_ACCOUNT_SID: z.string().optional(),
    TWILIO_AUTH_TOKEN: z.string().optional(),
    TWILIO_FROM_NUMBER: z.string().optional(),
    OTP_SMS_WEBHOOK_URL: z.string().optional(),
    OTP_WEBHOOK_SECRET: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && env.PHOTO_STORAGE_DRIVER === 'local') {
      ctx.addIssue({
        code: 'custom',
        path: ['PHOTO_STORAGE_DRIVER'],
        message:
          'Local photo storage is not allowed in production: deployment disks are not persistent (D-017, TD-03).',
      });
    }
    if (env.PHOTO_STORAGE_DRIVER === 's3') {
      ctx.addIssue({
        code: 'custom',
        path: ['PHOTO_STORAGE_DRIVER'],
        message: "The 's3' photo driver is not implemented. Use 'replit' (D-028).",
      });
    }
    if (env.NODE_ENV === 'production' && !env.APP_ORIGIN.startsWith('https://')) {
      ctx.addIssue({
        code: 'custom',
        path: ['APP_ORIGIN'],
        message: 'APP_ORIGIN must be the https address of the deployment in production.',
      });
    }
    if (env.PHOTO_STORAGE_DRIVER === 'local' && !env.LOCAL_PHOTO_DIR) {
      ctx.addIssue({
        code: 'custom',
        path: ['LOCAL_PHOTO_DIR'],
        message: 'LOCAL_PHOTO_DIR is required for the local driver.',
      });
    }
  });

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | undefined;

export function getEnv(): Env {
  if (!cached) {
    const environment = { ...process.env };
    // Replit previews expose the app on :5000, even when the workspace's
    // APP_ORIGIN secret was configured for an earlier development port.
    // Keep CSRF validation exact by using the active preview origin in dev;
    // published deployments continue to use their explicit APP_ORIGIN.
    if (environment.NODE_ENV === 'development' && environment.REPLIT_DEV_DOMAIN) {
      environment.APP_ORIGIN = `https://${environment.REPLIT_DEV_DOMAIN}:5000`;
    }
    const parsed = EnvSchema.safeParse(environment);
    if (!parsed.success) {
      const details = parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ');
      throw new Error(`Invalid environment configuration: ${details}`);
    }
    cached = parsed.data;
  }
  return cached;
}
