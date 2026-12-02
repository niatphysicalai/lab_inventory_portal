/**
 * Central Manager browser walkthrough against the REAL database (integration phase).
 *   npm run db:migrate && npm run db:seed   (fresh database), then npm run dev
 *   E2E_CM_PASSWORD=<dev CM password> node tests/e2e/cm-integration.mjs <screenshot-dir>
 * Uses the installed Microsoft Edge (Playwright channel 'msedge'). Every action writes to PostgreSQL, so
 * one-off flows (hand-back receipt, waiting requests) are skipped once used up; re-seed to reset.
 * Not part of `npm test`. To be converted into Playwright specs by the qa-engineer.
 */
// Drives the real Central Manager app (dev server) in Microsoft Edge and reports what it finds.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');

const BASE = process.env.E2E_BASE ?? 'http://localhost:3000';
const PASSWORD = process.env.E2E_CM_PASSWORD;
if (!PASSWORD) throw new Error('Set E2E_CM_PASSWORD (the development Central Manager password).');
const RUN = Date.now().toString(36).toUpperCase();
const OUT = process.argv[2];
const browser = await chromium.launch({ channel: 'msedge' });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(`pageerror @ ${page.url()}: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') problems.push(`console @ ${page.url()}: ${m.text().slice(0, 300)}`);
});
page.on('response', (r) => {
  if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url()}`);
});
const log = (...a) => console.log(...a);
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const shot = (name) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });
const go = async (path) => {
  await page.goto(BASE + path, { waitUntil: 'networkidle' });
};
const h1 = async () => (await page.locator('h1').first().textContent())?.trim();
const ok = (label, cond) => log(`${cond ? 'PASS' : 'FAIL'}  ${label}`);

// --- unauthenticated access is redirected ---
await go('/cm/labs');
ok('unauthenticated /cm/labs redirects to sign-in', page.url().includes('/sign-in'));

// --- sign in: validation, wrong password, success ---
await page.click('button[type=submit]');
ok(
  'empty sign-in shows field errors',
  (await page.locator('text=Enter your work email address.').count()) === 1,
);
await page.fill('#email', 'anjali.menon@example.org');
await page.fill('#password', 'wrong-password');
await page.click('button[type=submit]');
await page.waitForSelector('text=Email or password is incorrect');
ok('wrong password refused with plain message', true);
await shot('00-sign-in-error');
await page.fill('#password', PASSWORD);
await page.click('button[type=submit]');
await page.waitForURL('**/cm');
ok('sign-in lands on Home', (await h1()) === 'Home');

// --- every route renders with one h1 ---
const routes = [
  '/cm',
  '/cm/labs',
  '/cm/labs?lifecycle=CLOSING',
  '/cm/people',
  '/cm/stock',
  '/cm/stock?status=FLAGGED',
  '/cm/stock/upload',
  '/cm/stock/upload?tab=one',
  '/cm/send',
  '/cm/send?tab=open',
  '/cm/incoming',
  '/cm/transfers',
  '/cm/transfers?tab=decided',
  '/cm/transfers?tab=progress',
  '/cm/transfers/new',
  '/cm/problems',
  '/cm/audits',
  '/cm/audits?tab=day-end',
  '/cm/settings/checklist',
];
for (const r of routes) {
  await go(r);
  const count = await page.locator('h1').count();
  ok(`route ${r} renders (h1="${await h1()}")`, count === 1);
}

// Detail routes discovered from the UI
await go('/cm/labs?lifecycle=CLOSING');
const pune = page.locator('tbody a', { hasText: 'Pune Lab' }).first();
await pune.click();
await page.waitForSelector('text=Pune Lab is closing.');
ok('closing lab shows deactivation blockers', (await page.locator('text=Blocking').count()) >= 1);
await shot('02-lab-closing');
for (const tab of ['Staff', 'Audits', 'Day-end', 'History']) {
  await page.getByRole('link', { name: tab, exact: true }).click();
  await page.waitForLoadState('networkidle');
  ok(`lab tab ${tab} renders`, (await page.locator('h1').count()) === 1);
}
await go('/cm/labs?lifecycle=DEACTIVATED');
await page.locator('tbody a').first().click();
await page.waitForURL(/\/cm\/labs\/[0-9a-f-]+$/);
await page.waitForSelector('h1');
ok(
  'deactivated lab shows banner and Reactivate',
  (await page.locator('text=This lab is deactivated.').count()) === 1 &&
    (await page.getByRole('button', { name: 'Reactivate lab' }).count()) === 1,
);

// --- Home: pending work links lead to their screens; three-click holder lookup ---
await go('/cm');
await shot('01-home');
const pendingLinks = await page
  .locator('section[aria-labelledby=waiting] a')
  .evaluateAll((as) => as.map((a) => a.getAttribute('href')));
ok(`home has 4 pending-work links (${pendingLinks.join(' | ')})`, pendingLinks.length === 4);
await page.fill('#global-search', 'raspberry');
await page.waitForSelector('[role=listbox] [role=option]');
const firstResult =
  (await page.locator('[role=listbox] [role=option]').first().textContent()) ?? '';
ok(
  `header search shows status + responsible without leaving Home: "${firstResult.slice(0, 90)}"`,
  firstResult.includes('Responsible:'),
);
await page.locator('[role=listbox] [role=option] a').first().click();
await page.waitForURL('**/cm/items/**');
await page.waitForSelector('text=Where it is');
ok(
  'one click from search opens the item page with "Where it is"',
  (await page.locator('text=Where it is').count()) === 1,
);
await shot('04-item');

// --- Stock: filter, search, pagination, selection -> send ---
await go('/cm/stock');
await page.selectOption('select[aria-label=Status]', 'WITH_CENTRAL_MANAGER');
await page.waitForURL('**status=WITH_CENTRAL_MANAGER**');
await page.waitForLoadState('networkidle');
const statusCells = await page.locator('tbody tr').count();
ok(`stock status filter applied (${statusCells} rows)`, statusCells > 0);
await page.locator('tbody input[type=checkbox]').nth(0).check();
await page.locator('tbody input[type=checkbox]').nth(1).check();
ok('selection bar appears', (await page.locator('text=2 selected').count()) === 1);
await shot('03-stock-selection');
await page.getByRole('link', { name: 'Send to lab' }).last().click();
await page.waitForURL('**/cm/send?alloc=**');
await page.waitForLoadState('networkidle');
await page.waitForSelector('tbody input[type=number]');
const prefilled = await page
  .locator('tbody input[type=number]')
  .evaluateAll((els) => els.filter((e) => Number(e.value) > 0).length);
ok(`send wizard prefilled ${prefilled} lines from selection`, prefilled === 2);
await page.getByRole('button', { name: 'Continue' }).click();
const labSelect = page.locator('#send-lab');
const enabledLab = await labSelect.locator('option:not([disabled])').nth(1).getAttribute('value');
await labSelect.selectOption(enabledLab);
await page.getByRole('button', { name: 'Continue' }).click();
await page.getByRole('button', { name: /^Send / }).click();
await page.getByRole('dialog').getByRole('button', { name: 'Send' }).click();
await page.waitForSelector('text=Sent to');
ok('shipment sent and success shown', true);
await go('/cm/send?tab=open');
ok('new shipment appears in Open shipments', (await page.locator('tbody tr').count()) >= 3);

// --- Upload stock: invalid file saves nothing; valid file saves ---
await go('/cm/stock/upload');
const errorsCsv = 'Name,Quantity,Unit cost\n,2,20\nKit,two,30\n';
await page.setInputFiles('input[type=file]', {
  name: 'bad.csv',
  mimeType: 'text/csv',
  buffer: Buffer.from(errorsCsv),
});
await page.getByRole('button', { name: 'Check file' }).click();
await page.waitForSelector('text=Nothing was saved');
ok(
  'invalid file: "Nothing was saved" + row errors, no preview',
  (await page.locator('text=rows are valid').count()) === 0 &&
    (await page.locator('table >> text=Name is missing').count()) === 1,
);
await shot('05-upload-invalid');
await page.setInputFiles('input[type=file]', {
  name: 'good.csv',
  mimeType: 'text/csv',
  buffer: Buffer.from(
    `Name,Quantity,Unit cost,Serial or tag number\nTest kit,4,450,\nTest board,1,9000,TB-${RUN}\n`,
  ),
});
await page.getByRole('button', { name: /Check/ }).click();
await page.waitForSelector('text=All 2 rows are valid.');
await page.getByRole('button', { name: 'Save 2 items' }).click();
await page.getByRole('dialog').getByRole('button', { name: 'Save items' }).click();
await page.waitForSelector('text=2 items added');
ok('valid file saved, success shown', true);
await page
  .setInputFiles('input[type=file]', {
    name: 'sheet.xlsx',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('x'),
  })
  .catch(() => {});
await go(`/cm/stock?q=TB-${RUN}`);
ok('uploaded item is searchable in Stock', (await page.locator('tbody tr').count()) === 1);

// --- Add one item: validation ---
await go('/cm/stock/upload?tab=one');
await page.getByRole('button', { name: 'Add item' }).click();
ok(
  'add-one-item validation errors',
  (await page.locator('text=Enter the item name.').count()) === 1,
);

// --- Incoming: partial acceptance + flag needs reason and note ---
await go('/cm/incoming');
if (await page.locator('tbody a').count()) {
  await page.locator('tbody a').first().click();
  await page.waitForURL(/\/cm\/incoming\/[0-9a-f-]+$/);
  await page.waitForSelector('tbody input[type=number]');
  const qtyInputs = page.locator('tbody input[type=number]');
  await qtyInputs.first().fill('2');
  const acceptBtn = page.getByRole('button', { name: /^Accept \d/ });
  const footer = (await acceptBtn.textContent())?.trim();
  await acceptBtn.click();
  ok(
    `flag without reason/note refused (footer "${footer}")`,
    (await page.locator('text=Choose a reason and add a note').count()) === 1,
  );
  await page.locator('tbody select').first().selectOption('DAMAGED');
  await page.locator('tbody input[placeholder="Note (required)"]').first().fill('Box crushed');
  await page.locator('tbody input[type=file]').first().setInputFiles({
    name: 'damage.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  await page.waitForSelector('text=damage.png');
  ok('flag photo uploaded (real file, POST /api/v1/photos)', true);
  await shot('06-incoming-editor');
  await page.getByRole('button', { name: /^Accept \d/ }).click();
  await shot('06b-incoming-confirm');
  await page
    .getByRole('dialog')
    .locator('button', { hasText: /^Accept \d/ })
    .click();
  await page.waitForSelector('text=Received:');
  ok(
    `hand-back received; lab state message: "${(await page.locator('[role=status] p, [role=alert] p').first().textContent())?.trim()}"`,
    (await page.locator('text=stays Closing').count()) === 1,
  );
  await go('/cm/problems?source=FLAGGED_ON_RECEIPT');
  ok('new flag appears in Problems', (await page.locator('text=Box crushed').count()) === 1);
  await page.locator('tbody a').first().click();
  await page.waitForURL('**/cm/items/**');
  await page.waitForSelector('#history-title');
  ok('problem row opens item history', (await page.locator('#history-title').count()) === 1);
  const photo = page.locator('img[src^="/api/v1/photos/"]').first();
  await photo.waitFor();
  ok(
    'uploaded flag photo is served back and displayed on the item history',
    await photo.evaluate((img) => img.complete && img.naturalWidth > 0),
  );
} else
  log('SKIP  incoming: no hand-back left in this database (already received; re-seed to reset)');

// --- Transfers: decline needs note; go ahead starts transfer ---
await go('/cm/transfers');
const waitingCount = await page.getByRole('button', { name: 'Decline' }).count();
if (waitingCount >= 2) {
  await page.getByRole('button', { name: 'Decline' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Decline request' }).click();
  ok(
    'decline without note refused',
    (await page.locator('text=Add a note explaining why.').count()) === 1,
  );
  await page.getByRole('dialog').locator('textarea').fill('No spare stock this term.');
  await page.getByRole('dialog').getByRole('button', { name: 'Decline request' }).click();
  await page.waitForSelector('text=Request declined.');
  ok('request declined + toast', true);
} else log('SKIP  decline: fewer than 2 waiting requests left in this server');
await go('/cm/transfers');
if (await page.getByRole('link', { name: 'Go ahead' }).count()) {
  await page.getByRole('link', { name: 'Go ahead' }).first().click();
  await page.waitForURL('**/cm/transfers/new?request=**');
  const fromSel = page.locator('#tr-from');
  const fromVal = await fromSel.locator('option:not([disabled])').nth(1).getAttribute('value');
  await fromSel.selectOption(fromVal);
  await page.waitForURL('**fromLab=**');
  await page.waitForFunction(
    (v) =>
      document.querySelector('#tr-from')?.value === v &&
      document.querySelectorAll('tbody input[type=number]').length > 0,
    fromVal,
  );
  await page.locator('tbody input[type=number]').first().fill('1');
  await shot('08-transfer');
  await page.getByRole('button', { name: 'Review transfer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start transfer' }).click();
  await page.waitForSelector('text=Transfer started');
  ok('transfer started from request', true);
} else log('SKIP  go ahead: no waiting request left in this server');

// --- Labs: create (validation + duplicate), deactivate ---
await go('/cm/labs');
await page.getByRole('button', { name: 'Create lab' }).click();
await page.getByRole('dialog').getByRole('button', { name: 'Create lab' }).click();
ok('create lab validation', (await page.locator('text=Enter the lab name.').count()) === 1);
await page.fill('#lab-name', `Test Lab ${RUN}`);
await page.fill('#lab-college-key', 'DIT-HYD');
await page.fill('#lab-college-name', 'Deccan Institute of Technology');
await page.fill('#lab-location', 'Gachibowli');
await page.getByRole('dialog').getByRole('button', { name: 'Create lab' }).click();
await page.waitForSelector('text=A lab already exists for this college');
ok('duplicate college refused', true);
await shot('09-create-lab-duplicate');
await page.fill('#lab-college-key', `NEW-${RUN}`);
await page.getByRole('dialog').getByRole('button', { name: 'Create lab' }).click();
await page.waitForURL(/\/cm\/labs\/[0-9a-f-]+$/);
ok('lab created and opened', ((await h1()) ?? '').startsWith(`Test Lab ${RUN}`));
await page.getByRole('button', { name: 'Deactivate lab' }).click();
await page.getByRole('alertdialog').getByRole('button', { name: 'Deactivate lab' }).click();
// A new lab holds nothing, so deactivation finishes at once (decision 2026-12-02); the toast says so.
await page.waitForSelector(
  `text=Test Lab ${RUN} had nothing to hand back, so it is now Deactivated.`,
);
ok('empty lab deactivation finishes at once with an accurate message', true);

// --- People: add duplicate email, deactivate ---
await go('/cm/people');
await page.getByRole('button', { name: 'Add person' }).click();
await page.fill('#person-name', `Test Person ${RUN}`);
await page.fill('#person-email', 'anjali.menon@example.org');
await page.getByRole('dialog').getByRole('button', { name: 'Add person' }).click();
await page.waitForSelector('text=This email is already used by Anjali Menon');
ok('duplicate staff email refused', true);
await page.fill('#person-email', `test.${RUN.toLowerCase()}@example.org`);
await page.getByRole('dialog').getByRole('button', { name: 'Add person' }).click();
await page.waitForSelector(`text=Test Person ${RUN} added.`);
ok('person added', true);
await go(`/cm/people?q=${encodeURIComponent('Test Person ' + RUN)}`);
await page.waitForLoadState('networkidle');
await page.getByRole('button', { name: 'Deactivate' }).first().click();
await page.getByRole('alertdialog').getByRole('button', { name: 'Deactivate' }).click();
await page.waitForSelector(`text=Test Person ${RUN} deactivated.`);
ok('person deactivated', true);
await go('/cm/people');
await page.getByRole('link', { name: 'Replace…' }).first().click();
await page.waitForURL('**/replace');
await shot('10-replace');
ok('replace wizard opens', (await page.locator('text=Who replaces').count()) === 1);

// --- Checklist: reorder + add + save ---
await go('/cm/settings/checklist');
ok(
  'save disabled until changed',
  await page.getByRole('button', { name: 'Save checklist' }).isDisabled(),
);
await page
  .getByRole('button', { name: /Move .* down/ })
  .first()
  .click();
await page.getByRole('button', { name: 'Add item' }).click();
await page.locator('ol[aria-label="Checklist from tomorrow"] input').last().fill('Close windows');
await page.getByRole('button', { name: 'Save checklist' }).click();
await shot('11-checklist-confirm');
await page.getByRole('dialog').getByRole('button', { name: 'Save checklist' }).click();
await page.waitForSelector('text=Checklist saved. It applies from tomorrow.');
ok('checklist saved for tomorrow', true);

// --- Audits ---
await go('/cm/audits');
await page.locator('tbody a').first().click();
await page.waitForURL('**/cm/audits/**');
ok(
  'audit detail shows both groups',
  (await page.locator('h2', { hasText: 'Items in the lab' }).count()) === 1 &&
    (await page.locator('h2', { hasText: 'Items with students' }).count()) === 1,
);
await shot('12-audit');
const thumb = page.locator('button[aria-label^="View audit photo"]').first();
if (await thumb.count()) {
  await thumb.click();
  ok(
    'photo viewer opens',
    (await page.getByRole('dialog').count()) === 1 &&
      ((await page.getByRole('dialog').locator('img').count()) === 1 ||
        (await page.getByRole('dialog').locator('text=/can.t be shown right now/').count()) === 1),
  );
  await page.keyboard.press('Escape');
}
await go('/cm/audits?tab=day-end&status=not-closed');
ok('day-end not-closed filter', (await page.locator('tbody tr').count()) > 0);

// --- Keyboard: skip link and "/" shortcut ---
await go('/cm/labs');
await page.keyboard.press('Tab');
ok(
  'first Tab focuses "Skip to content"',
  ((await page.evaluate(() => document.activeElement?.textContent)) ?? '').includes(
    'Skip to content',
  ),
);
await page.locator('body').click({ position: { x: 900, y: 600 } });
await page.keyboard.press('/');
ok(
  '"/" focuses item search',
  (await page.evaluate(() => document.activeElement?.id)) === 'global-search',
);

// --- Viewport 1280x720 ---
await page.setViewportSize({ width: 1280, height: 720 });
await go('/cm/stock');
const overflow = await page.evaluate(
  () => document.documentElement.scrollWidth > window.innerWidth,
);
ok('no horizontal page scroll at 1280×720', !overflow);
await shot('13-stock-1280');

// --- Sign out ---
await page.getByRole('button', { name: 'Sign out' }).click();
await page.waitForURL('**/sign-in');
await go('/cm');
ok('after sign-out /cm redirects to sign-in', page.url().includes('/sign-in'));

log(
  problems.length
    ? `\nPROBLEMS (${problems.length}):\n` + [...new Set(problems)].join('\n')
    : '\nNo console errors, page errors or HTTP 5xx.',
);
await browser.close();
