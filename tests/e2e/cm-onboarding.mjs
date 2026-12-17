/**
 * First-password flow in the browser against the REAL database (Q-17 decision). Not part of `npm test`.
 *   [E2E_CM_NIAT_ID=0] E2E_CM_PASSWORD=… E2E_BASE=http://localhost:3000 node tests/e2e/cm-onboarding.mjs
 * CM adds a Lab Associate by NIAT ID (no email) → the initial password is shown → the person signs in with
 * their NIAT ID → is asked to set their own → is then refused the Central Manager area.
 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');

const BASE = process.env.E2E_BASE ?? 'http://localhost:3000';
const PASSWORD = process.env.E2E_CM_PASSWORD;
const CM_NIAT_ID = process.env.E2E_CM_NIAT_ID ?? '0';
if (!PASSWORD) throw new Error('Set E2E_CM_PASSWORD.');
const run = Date.now().toString(36);
const niatId = `ONB${run}`.toUpperCase();
let failures = 0;
const ok = (label, cond) => {
  if (!cond) failures++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}`);
};

const browser = await chromium.launch({ channel: 'msedge' });
const cmPage = await (
  await browser.newContext({ viewport: { width: 1440, height: 900 } })
).newPage();
await cmPage.goto(`${BASE}/sign-in`);
await cmPage.fill('#niat-id', CM_NIAT_ID);
await cmPage.fill('#password', PASSWORD);
await cmPage.click('button[type=submit]');
await cmPage.waitForURL('**/cm');
await cmPage.goto(`${BASE}/cm/people`, { waitUntil: 'networkidle' });
await cmPage.getByRole('button', { name: 'Add person' }).click();
const drawer = cmPage.getByRole('dialog');
await cmPage.fill('#person-name', `Onboarding Person ${run}`);
await cmPage.fill('#person-niat-id', niatId);
await drawer.getByLabel('Lab Manager', { exact: true }).check();
await drawer.getByRole('button', { name: 'Add person' }).click();
const code = cmPage.locator('code[aria-label="Temporary password"]');
await code.waitFor();
const temporary = (await code.textContent())?.trim() ?? '';
ok('the initial password is shown to the CM', temporary === 'nxtwave');
ok(
  'the NIAT ID is shown with it',
  (await cmPage.getByRole('dialog').getByText(niatId).count()) >= 1,
);
await cmPage.getByRole('button', { name: 'I have given it to them' }).click();

const personPage = await (
  await browser.newContext({ viewport: { width: 1440, height: 900 } })
).newPage();
await personPage.goto(`${BASE}/sign-in`);
await personPage.fill('#niat-id', niatId);
await personPage.fill('#password', temporary);
await personPage.click('button[type=submit]');
await personPage.waitForSelector('h1:has-text("Set a new password")');
ok('first sign-in asks for a new password', true);
await personPage.fill('#current', temporary);
await personPage.fill('#next', 'short');
await personPage.fill('#confirm', 'short');
await personPage.click('button[type=submit]');
ok(
  'a too-short password is refused on screen',
  (await personPage.locator('text=Use at least 8 characters.').count()) >= 1,
);
const chosen = `my own passphrase ${run}`;
await personPage.fill('#next', chosen);
await personPage.fill('#confirm', chosen);
await personPage.click('button[type=submit]');
await personPage.waitForURL('**/sign-in?reason=role');
ok(
  'after setting it, a Lab Manager is refused the Central Manager area with a plain message',
  (await personPage.locator('text=This part of the portal is for the Central Manager.').count()) ===
    1,
);
const api = await personPage.request.get(`${BASE}/api/v1/home`);
ok(`direct API call to a CM endpoint is refused (${api.status()})`, api.status() === 403);

// The initial password no longer works.
const fresh = await (await browser.newContext()).newPage();
await fresh.goto(`${BASE}/sign-in`);
await fresh.fill('#niat-id', niatId);
await fresh.fill('#password', temporary);
await fresh.click('button[type=submit]');
await fresh.waitForSelector('text=NIAT ID or password is incorrect');
ok('the initial password stops working once replaced', true);

await browser.close();
console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED');
process.exit(failures ? 1 : 0);
