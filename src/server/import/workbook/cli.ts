/**
 * Real-data import of a university-wise inventory register (D-031).
 *
 *   npm run import:inventory -- --file <workbook.xlsx> [--decisions <decisions.json>] --report-dir <dir>
 *        [--write-decisions-template <decisions.json>] [--apply]
 *
 * - Default is a DRY RUN: parse, validate, plan and write the report; nothing is written to the database.
 * - --apply writes the plan in one transaction (see apply.ts) to the database in DATABASE_URL.
 * - The workbook, the decisions file and the reports must live OUTSIDE this repository (company data is private;
 *   this repository is public). The command refuses paths inside it.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { basename, join, resolve, sep } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '@/server/db/schema';
import { readXlsx } from '@/server/import/workbook/xlsx-reader';
import {
  buildPlan,
  indexCandidates,
  parseRegister,
  type Decisions,
} from '@/server/import/workbook/university-inventory';
import { applyPlan, batchIdOf, preflight } from '@/server/import/workbook/apply';

const REPO = resolve(process.cwd());

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

function outsideRepo(p: string, what: string) {
  const abs = resolve(p);
  if (abs === REPO || abs.startsWith(REPO + sep))
    throw new Error(
      `Refused: the ${what} must be outside the repository (company data is private).`,
    );
  return abs;
}

async function main() {
  const file = arg('file');
  const reportDir = arg('report-dir');
  if (!file || !reportDir)
    throw new Error(
      'Usage: npm run import:inventory -- --file <workbook.xlsx> --report-dir <dir> [--decisions <json>] [--write-decisions-template <json>] [--apply]',
    );
  const filePath = outsideRepo(file, 'workbook');
  const outDir = outsideRepo(reportDir, 'report folder');
  const bytes = readFileSync(filePath);
  const batch = batchIdOf(bytes);
  const parsed = parseRegister(readXlsx(filePath));

  const tpl = arg('write-decisions-template');
  if (tpl) {
    const target = outsideRepo(tpl, 'decisions file');
    if (existsSync(target))
      throw new Error('Refused: the decisions file already exists (not overwriting).');
    const keys = [...new Set(parsed.sheets.flatMap((s) => s.lines.map((l) => l.key)))].sort();
    const template: Decisions & { _readme: string[] } = {
      _readme: [
        'PRIVATE company decisions for the inventory import. Keep outside the repository.',
        'campuses: per sheet name — labName, collegeName, location, collegeKey (official SSO college id or null), confirmed, skip.',
        'indexCandidates are suggestions only; confirm or correct, then set confirmed: true.',
        'equivalentProducts: groups of product keys that are the SAME product (first key wins). Leave empty when unsure.',
        'unitCostRupees: unit cost per product key; unknown costs import as 0 and are flagged.',
        'lines: per "SHEET!ROW" — { "qty": <corrected whole number>, "skip": true, "note": "why" }.',
      ],
      campuses: Object.fromEntries(
        parsed.sheets.map((s) => [
          s.name,
          {
            labName: s.name,
            collegeName: s.name,
            location: '',
            collegeKey: null,
            confirmed: false,
            skip: false,
            indexCandidates: indexCandidates(s.name, parsed.indexEntries),
          },
        ]),
      ),
      equivalentProducts: [],
      unitCostRupees: Object.fromEntries(keys.map((k) => [k, null as unknown as number])),
      lines: {},
    };
    writeFileSync(target, JSON.stringify(template, null, 2), 'utf8');
    console.log(`Decisions template written to ${target}`);
  }

  const decisionsPath = arg('decisions');
  const decisions: Decisions = decisionsPath
    ? (JSON.parse(readFileSync(outsideRepo(decisionsPath, 'decisions file'), 'utf8')) as Decisions)
    : {};
  // Template placeholders (null costs) mean "unknown".
  if (decisions.unitCostRupees)
    for (const [k, v] of Object.entries(decisions.unitCostRupees))
      if (typeof v !== 'number') delete decisions.unitCostRupees[k];
  const plan = buildPlan(parsed, decisions);

  mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const byType = plan.issues.reduce<Record<string, number>>((m, i) => {
    m[i.type] = (m[i.type] ?? 0) + 1;
    return m;
  }, {});
  writeFileSync(
    join(outDir, `import-plan-${stamp}.json`),
    JSON.stringify({ batch, ...plan }, null, 1),
    'utf8',
  );
  const csvEsc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  writeFileSync(
    join(outDir, `import-issues-${stamp}.csv`),
    ['type,sheet,at,component,detail,blocksLine']
      .concat(
        plan.issues.map((i) =>
          [i.type, i.sheet, i.at, i.component, i.detail, i.blocksLine].map(csvEsc).join(','),
        ),
      )
      .join('\n'),
    'utf8',
  );

  console.log(`Workbook ${basename(filePath)} — batch ${batch}`);
  console.log(
    `Sheets ${plan.totals.sheets} · source lines ${plan.totals.sourceLines} · to import ${plan.totals.importedLines} lines / ${plan.totals.units} units · skipped ${plan.totals.skippedLines}`,
  );
  console.log(
    `Labs ${plan.labs.length} · products ${plan.products.length} · issues ${JSON.stringify(byType)}`,
  );
  console.log(`Report written to ${outDir}`);

  const url = process.env.DATABASE_URL;
  if (!url) {
    if (flag('apply')) throw new Error('DATABASE_URL is required for --apply.');
    console.log('DRY RUN (no DATABASE_URL): nothing was written.');
    return;
  }
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema });
  try {
    if (!flag('apply')) {
      const { problems } = await preflight(db, plan, batch);
      console.log(
        problems.length ? `Pre-flight problems:\n- ${problems.join('\n- ')}` : 'Pre-flight: OK.',
      );
      console.log('DRY RUN: nothing was written. Re-run with --apply to import.');
      return;
    }
    const result = await applyPlan(db, plan, {
      batch,
      sourceLabel: 'the university-wise inventory register',
    });
    writeFileSync(
      join(outDir, `import-result-${stamp}.json`),
      JSON.stringify(result, null, 1),
      'utf8',
    );
    console.log(
      `IMPORTED: ${result.labsCreated} labs, ${result.itemsCreated} items, ${result.shipmentsCreated} shipments, ${result.linesMoved} lines, ${result.units} units (batch ${result.batch}).`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
