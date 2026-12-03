import 'server-only';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getEnv } from '@/server/config/env';
import * as schema from '@/server/db/schema';

/**
 * Single shared connection pool and Drizzle instance (D-009).
 * Created lazily so that importing this module never opens a connection at build time.
 */
let pool: Pool | undefined;
let database: NodePgDatabase<typeof schema> | undefined;

export function getDb(): NodePgDatabase<typeof schema> {
  if (!database) {
    pool = new Pool({ connectionString: getEnv().DATABASE_URL, max: 10 });
    // An idle connection dropped by the server (restart, failover) must not crash the app; the pool
    // replaces it on the next query. Without a listener Node treats the event as an uncaught error.
    pool.on('error', (error) =>
      console.error(
        JSON.stringify({
          level: 'error',
          event: 'db.pool.idle_client_error',
          error: error.message,
        }),
      ),
    );
    database = drizzle(pool, { schema });
  }
  return database;
}

export type Db = ReturnType<typeof getDb>;
