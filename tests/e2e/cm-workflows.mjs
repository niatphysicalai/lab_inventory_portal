/**
 * Remaining Central Manager workflows in the browser against the REAL database (integration phase).
 *   [E2E_CM_NIAT_ID=0] E2E_CM_PASSWORD=… E2E_BASE=http://localhost:3000 node tests/e2e/cm-workflows.mjs
 * Lab edit · staff assignment · staff replacement · empty-lab deactivation and reactivation · stock correction ·
 * a stale-state conflict between two tabs (input kept) · add one item · a double-clicked submit (applied once).
 * Needs the development seed (two unassigned Lab Associates). Not part of `npm test`.
 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');

const BASE = process.env.E2E_BASE ?? 'http://localhost:3000';
const PASSWORD = process.env.E2E_CM_PASSWORD;
const CM_NIAT_ID = process.env.E2E_CM_NIAT_ID ?? '0';
if (!PASSWORD) throw new Error('Set E2E_CM_PASSWORD.');
const RUN = Date.now().toString(36).toUpperCase();
let failures = 0;
const ok = (label, cond) => {
  if (!cond) failures++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}`);
};

const browser = await chromium.launch({ channel: 'msedge' });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
page.on('response', (r) => r.status() >= 500 && problems.push(`HTTP ${r.status()} ${r.url()}`));
const go = (path, p = page) => p.goto(BASE + path, { waitUntil: 'networkidle' });
const dialog = (p = page) => p.getByRole('dialog').or(p.getByRole('alertdialog'));
const api = async (method, path, data) => {
  const res = await page.request.fetch(`${BASE}/api/v1${path}`, {
    method,
    data,
    headers: { Origin: BASE, 'Idempotency-Key': crypto.randomUUID() },
  });
  return res.json();
};

await go('/sign-in');
await page.fill('#niat-id', CM_NIAT_ID);
await page.fill('#password', PASSWORD);
await page.click('button[type=submit]');
await page.waitForURL('**/cm');

// Setup: a new empty lab (API) and two unassigned Lab Associates from the seed.
const lab = (
  await api('POST', '/labs', {
    name: `Workflow Lab ${RUN}`,
    collegeKey: `WF-${RUN}`,
    collegeName: `Workflow College ${RUN}`,
    location: 'Block W',
  })
).data;
const staff = (
  await api('GET', '/staff?role=LAB_ASSOCIATE&status=ACTIVE&pageSize=100')
).data.filter((p) => p.labs.length === 0);
if (staff.length < 2)
  throw new Error('Needs two unassigned active Lab Managers (re-seed the database).');
const [first, second] = staff;

// 1. Edit lab.
await go(`/cm/labs/${lab.id}`);
await page.getByRole('button', { name: 'Edit' }).click();
await page.fill('#lab-location', 'Block W, first floor');
await dialog().getByRole('button', { name: /^Save/ }).click();
await page.waitForSelector('text=Lab updated.');
await page.reload({ waitUntil: 'networkidle' });
ok(
  'lab edit saved and shown after reload',
  (await page.locator('text=Block W, first floor').count()) >= 1,
);

// 2. Assign a Lab Associate (Staff tab).
await go(`/cm/labs/${lab.id}?tab=staff`);
await page.getByRole('button', { name: 'Change staff' }).click();
await page.selectOption('#assign-la', first.id);
await dialog().getByRole('button', { name: 'Review change' }).click();
await dialog().getByRole('button', { name: 'Save changes' }).click();
await page.waitForSelector('text=Staff updated.');
await page.reload({ waitUntil: 'networkidle' });
ok(`Lab Manager assigned (${first.name})`, (await page.locator(`text=${first.name}`).count()) >= 1);

// 3. Replace that Lab Associate with the other one and deactivate the old account.
await go(`/cm/people/${first.id}/replace`);
await page.selectOption('#replace-new', second.id);
for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Continue' }).click();
ok(
  'replace review says items move to the new person',
  (await page.locator(`text=/move from ${first.name} to ${second.name}/`).count()) === 1,
);
await page.getByRole('button', { name: `Replace ${first.name}` }).click();
await dialog().getByRole('button', { name: 'Replace', exact: true }).click();
await page.waitForURL(`**/cm/labs/${lab.id}?tab=staff`);
await page.waitForLoadState('networkidle');
ok(
  `replacement shown on the lab (${second.name})`,
  (await page.locator(`text=${second.name}`).count()) >= 1,
);
const old = (await api('GET', `/staff/${first.id}`)).data;
ok(
  'the replaced account is deactivated (kept, not deleted)',
  old.status === 'DEACTIVATED' && old.name === first.name,
);

// 4. Empty lab: deactivate finishes at once; reactivate brings it back.
await go(`/cm/labs/${lab.id}`);
await page.getByRole('button', { name: 'Deactivate lab' }).click();
await dialog().getByRole('button', { name: 'Deactivate lab' }).click();
await page.waitForSelector('text=/now Deactivated/');
ok('an empty lab is Deactivated straight away, and the message says so', true);
await page.reload({ waitUntil: 'networkidle' });
await page.getByRole('button', { name: 'Reactivate lab' }).click();
await dialog().getByRole('button', { name: 'Reactivate lab' }).click();
await page.waitForSelector('text=/is active again/');
ok('reactivated', (await api('GET', `/labs/${lab.id}`)).data.lifecycle === 'ACTIVE');

// 5–6. Stock correction, and a stale second tab.
const item = (
  await api('POST', '/items', {
    name: `Workflow sensor ${RUN}`,
    quantity: 3,
    unitCostPaise: 12_000,
  })
).data;
const tabB = await context.newPage();
await go(`/cm/items/${item.id}`, tabB); // opened before the change: holds version 1
await go(`/cm/items/${item.id}`);
await page.getByRole('button', { name: 'Correct details' }).click();
await page.fill('#corr-name', `Workflow sensor v2 ${RUN}`);
await page.fill('#corr-reason', 'Typo in name');
await dialog().getByRole('button', { name: 'Review correction' }).click();
await dialog().getByRole('button', { name: 'Save correction' }).click();
await page.waitForSelector('text=Correction saved');
await page.reload({ waitUntil: 'networkidle' });
ok(
  'correction saved, shown, and written to history',
  (await page.locator(`text=Workflow sensor v2 ${RUN}`).count()) >= 1 &&
    (await page.locator('text=/Name: Workflow sensor/').count()) >= 1,
);

await tabB.getByRole('button', { name: 'Correct details' }).click();
await tabB.fill('#corr-name', `Stale edit ${RUN}`);
await dialog(tabB).getByRole('button', { name: 'Review correction' }).click();
await dialog(tabB).getByRole('button', { name: 'Save correction' }).click();
await tabB.waitForSelector('text=/changed this first|has changed/');
ok(
  'the stale tab is told someone changed it first; nothing saved',
  (await api('GET', `/items/${item.id}`)).data.name === `Workflow sensor v2 ${RUN}`,
);
await dialog(tabB).getByRole('button', { name: 'Back' }).click();
ok(
  'the person’s typed input is kept for another try',
  (await tabB.inputValue('#corr-name')) === `Stale edit ${RUN}`,
);

// 7–8. Add one item; a double-clicked confirmation creates it once.
await go('/cm/stock/upload?tab=one');
const name = `Double click kit ${RUN}`;
await page.fill('#one-name', name);
await page.fill('#one-qty', '4');
await page.fill('#one-cost', '250');
await page.getByRole('button', { name: 'Add item' }).click();
await dialog().getByRole('button', { name: 'Add item' }).dblclick();
await page.waitForSelector('text=Item added.');
await page.waitForLoadState('networkidle');
const found = (await api('GET', `/stock?q=${encodeURIComponent(name)}`)).page.total;
ok(`item added once despite a double click (found ${found})`, found === 1);

await browser.close();
console.log(
  problems.length
    ? `\nPROBLEMS:\n${[...new Set(problems)].join('\n')}`
    : '\nno page errors, no 5xx',
);
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures || problems.length ? 1 : 0);
