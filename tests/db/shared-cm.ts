/**
 * The one active Central Manager of a real-PostgreSQL test database (migration 0002 allows only one).
 * Reused across runs and suites; created only if missing.
 */
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '@/server/db/schema';

export async function activeCentralManager(db: NodePgDatabase<typeof schema>) {
  const [existing] = await db
    .select()
    .from(schema.users)
    .where(and(eq(schema.users.role, 'CENTRAL_MANAGER'), eq(schema.users.status, 'ACTIVE')))
    .limit(1);
  if (existing) return existing;
  const [created] = await db
    .insert(schema.users)
    .values({ role: 'CENTRAL_MANAGER', name: 'Test CM', email: `cm-${randomUUID()}@example.org` })
    .returning();
  return created!;
}
