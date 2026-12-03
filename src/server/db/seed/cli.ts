/**
 * DEVELOPMENT ONLY command-line entry points (run with tsx; they do not import 'server-only' modules):
 *   npm run db:seed                                   fictional 40-lab data set + dev Central Manager
 *   npm run db:dev-cm -- --email you@example.org --name "Your Name"   a dev Central Manager on an empty database
 * The password comes from DEV_CM_PASSWORD, or a random one is generated and printed once.
 * Both refuse NODE_ENV=production and never contain real credentials.
 * Security audit S10: they also require an explicit ALLOW_DEV_SEED=1 and refuse an https APP_ORIGIN, so a
 * shell where NODE_ENV is simply unset can't plant fictional accounts in a live database.
 */
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '@/server/db/schema';
import {
  assertDevelopment,
  createDevCentralManager,
  generateDevPassword,
  hashPassword,
} from '@/server/db/seed/dev-accounts';
import { seedDevelopmentData } from '@/server/db/seed/dev-seed';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  assertDevelopment();
  if (process.env.ALLOW_DEV_SEED !== '1')
    throw new Error('Refused: set ALLOW_DEV_SEED=1 to confirm this is a development database.');
  if ((process.env.APP_ORIGIN ?? '').startsWith('https://'))
    throw new Error('Refused: APP_ORIGIN is https, which looks like a live deployment.');
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required.');
  const command = process.argv[2];
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema });
  const password = process.env.DEV_CM_PASSWORD ?? generateDevPassword();
  try {
    if (command === 'seed') {
      const result = await seedDevelopmentData(db, {
        centralManagerPasswordHash: await hashPassword(password),
      });
      console.log(
        `Seeded ${result.labs} labs, ${result.users} people, ${result.items} items, ${result.allocations} allocations, ${result.historyLines} history lines.`,
      );
      console.log(`Development Central Manager: ${result.centralManagerEmail}`);
      for (const m of result.labManagerEmails)
        console.log(`Development Lab Manager (${m.lab}): ${m.email}`);
      console.log('All development staff accounts use the same development password.');
    } else if (command === 'dev-cm') {
      const email = arg('email');
      const name = arg('name');
      if (!email || !name)
        throw new Error('Usage: npm run db:dev-cm -- --email you@example.org --name "Your Name"');
      const user = await createDevCentralManager(db, { email, name, password });
      console.log(`Created development Central Manager ${user.email}.`);
    } else {
      throw new Error('Unknown command. Use "seed" or "dev-cm".');
    }
    if (!process.env.DEV_CM_PASSWORD)
      console.log(`Password (shown once, development only): ${password}`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
