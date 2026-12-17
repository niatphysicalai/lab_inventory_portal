/**
 * `npm run bootstrap:cm -- --niat-id 0 --name "Full Name" [--email you@org]` — see bootstrap-cm.ts.
 * Uses DATABASE_URL from the environment. Prints the temporary password once; it is never stored in plain text.
 */
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '@/server/db/schema';
import { bootstrapCentralManager } from '@/server/auth/bootstrap-cm';

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required.');
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    const result = await bootstrapCentralManager(drizzle(pool, { schema }), {
      niatId: arg('niat-id') ?? '0',
      email: arg('email'),
      name: arg('name') ?? '',
    });
    console.log(
      `Central Manager created: NIAT ID ${result.niatId}${result.email ? ` (${result.email})` : ''}`,
    );
    console.log(
      `Temporary password (shown once; must be changed at first sign-in): ${result.temporaryPassword}`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
