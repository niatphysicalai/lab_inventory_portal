import { expect, it } from 'vitest';
import { createTestDb } from '../../fixtures/test-db';
it('applies all migrations', async () => {
  const { client, close } = await createTestDb();
  const r = await client.query<{ n: number }>(
    "select count(*)::int as n from information_schema.tables where table_schema='public'",
  );
  expect(r.rows[0]?.n).toBeGreaterThanOrEqual(21);
  await close();
}, 60000);
