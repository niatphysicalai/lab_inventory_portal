/**
 * Idempotent CLI to attach product thumbnails (`/component-images/...`) to existing rows in `items`.
 *
 * Safe for both development and Replit production databases:
 *   - Only updates `items.image_url` (never touches quantities, allocations, history, users, or labs).
 *   - Skips items that already have `image_url` unless `--overwrite` is passed.
 *   - Supports `--dry-run` to preview matches without writing.
 *
 * Usage:
 *   npm run db:attach:item-images
 *   DATABASE_URL='<production-url>' npm run db:attach:item-images
 *   npm run db:attach:item-images -- --dry-run
 *   npm run db:attach:item-images -- --overwrite
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { items } from '@/server/db/schema';

interface CatalogImageEntry {
  name: string;
  category?: string;
  imageUrl: string;
}

const STOP = new Set([
  'module',
  'sensor',
  'board',
  'with',
  'for',
  'and',
  'the',
  'pack',
  'of',
  'pcs',
  'kit',
  'digital',
  'analog',
  'unit',
  'type',
]);

function exactKey(s: string): string {
  return s.trim().replace(/\s+/g, ' ').toLowerCase();
}

function looseKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b([a-z]{1,4})[\s-]+(\d{2,5}[a-z]?)\b/g, '$1$2')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tokensOf(s: string): Set<string> {
  return new Set(
    looseKey(s)
      .split(' ')
      .filter((w) => w.length >= 2 && !STOP.has(w)),
  );
}

function findMatch(
  itemName: string,
  byExact: Map<string, CatalogImageEntry>,
  byLoose: Map<string, CatalogImageEntry>,
  entries: { entry: CatalogImageEntry; tokens: Set<string> }[],
): CatalogImageEntry | null {
  const e = byExact.get(exactKey(itemName));
  if (e) return e;

  const l = byLoose.get(looseKey(itemName));
  if (l) return l;

  const t = tokensOf(itemName);
  if (t.size === 0) return null;

  let best: { entry: CatalogImageEntry; score: number } | null = null;
  for (const cand of entries) {
    if (cand.tokens.size === 0) continue;
    let inter = 0;
    for (const w of t) if (cand.tokens.has(w)) inter++;
    if (inter === 0) continue;
    const jaccard = inter / (t.size + cand.tokens.size - inter);
    if (jaccard >= 0.75 && (!best || jaccard > best.score)) {
      best = { entry: cand.entry, score: jaccard };
    }
  }
  return best?.entry ?? null;
}

function logTargetDatabase(url: string): void {
  try {
    const target = new URL(url);
    console.log(
      `Target database: ${target.hostname}${target.pathname} as ${target.username || '(default user)'}`,
    );
  } catch {
    // Ignore unparseable URLs here; pg Pool will report the exact error.
  }
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  const overwrite = process.argv.includes('--overwrite');

  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('Missing DATABASE_URL environment variable.');
    process.exit(1);
  }
  logTargetDatabase(url);

  const here = dirname(fileURLToPath(import.meta.url));
  const catalogPath = join(here, '../../../contracts/component-images.json');
  const catalog = JSON.parse(readFileSync(catalogPath, 'utf8')) as CatalogImageEntry[];

  const byExact = new Map<string, CatalogImageEntry>();
  const byLoose = new Map<string, CatalogImageEntry>();
  const tokenized = catalog.map((entry) => {
    const ek = exactKey(entry.name);
    const lk = looseKey(entry.name);
    if (!byExact.has(ek)) byExact.set(ek, entry);
    if (lk && !byLoose.has(lk)) byLoose.set(lk, entry);
    return { entry, tokens: tokensOf(entry.name) };
  });

  const pool = new Pool({ connectionString: url });
  try {
    const db = drizzle(pool);
    const rows = await db
      .select({ id: items.id, name: items.name, imageUrl: items.imageUrl, version: items.version })
      .from(items);

    let updated = 0;
    let skippedExisting = 0;
    const unmatched: string[] = [];

    for (const row of rows) {
      if (row.imageUrl && !overwrite) {
        skippedExisting++;
        continue;
      }
      const match = findMatch(row.name, byExact, byLoose, tokenized);
      if (!match) {
        unmatched.push(row.name);
        continue;
      }
      if (!dryRun) {
        await db
          .update(items)
          .set({ imageUrl: match.imageUrl, version: row.version + 1 })
          .where(eq(items.id, row.id));
      }
      updated++;
    }

    console.log(
      `${dryRun ? '[DRY RUN] ' : ''}Scanned ${rows.length} items: ${updated} matched & ${dryRun ? 'would update' : 'updated'}, ${skippedExisting} already had an image, ${unmatched.length} unmatched.`,
    );
    if (unmatched.length > 0) {
      const sample = [...new Set(unmatched)].slice(0, 15);
      console.log(
        `Sample unmatched item names (${sample.length} of ${new Set(unmatched).size} unique):`,
      );
      for (const name of sample) console.log(`  - ${name}`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
