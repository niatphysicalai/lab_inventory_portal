/**
 * Node.js-only start-up check, loaded by src/instrumentation.ts. Validates the environment once when the
 * server starts. On invalid settings it exits: Next.js would otherwise only log the failure and keep serving,
 * so a misconfigured deployment would look healthy. Replit then keeps the previous deployment.
 */
import { getEnv } from '@/server/config/env';

let env: ReturnType<typeof getEnv>;
try {
  env = getEnv(); // throws "Invalid environment configuration: …" with every problem listed
} catch (error) {
  console.error(JSON.stringify({ event: 'startup.refused', reason: (error as Error).message }));
  process.exit(1);
}
console.log(
  JSON.stringify({
    event: 'startup',
    nodeEnv: env.NODE_ENV,
    photoStorage: env.PHOTO_STORAGE_DRIVER,
    appOrigin: env.APP_ORIGIN,
    at: new Date().toISOString(),
  }),
);
