/**
 * First-password flow in the browser against the REAL database (Q-17 decision). Not part of `npm test`.
 *   E2E_CM_PASSWORD=… E2E_BASE=http://localhost:3000 node tests/e2e/cm-onboarding.mjs
 * CM adds a Lab Associate → the one-time temporary password is shown once → the person signs in with it →
 * must set their own → is then refused the Central Manager area (their own screens arrive in M3).
 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');

const BASE = process.env.E2E_BASE ?? 'http://localhost:3000';
const PASSWORD = process.env.E2E_CM_PASSWORD;
if (!PASSWORD) throw new Error('Set E2E_CM_PASSWORD.');
const run = Date.now().toString(36);
const email = `onboard.${run}@example.org`;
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
await cmPage.fill('#email', 'anjali.menon@example.org');
await cmPage.fill('#password', PASSWORD);
await cmPage.click('button[type=submit]');
await cmPage.waitForURL('**/cm');
await cmPage.goto(`${BASE}/cm/people`, { waitUntil: 'networkidle' });
await cmPage.getByRole('button', { name: 'Add person' }).click();
const drawer = cmPage.getByRole('dialog');
await cmPage.fill('#person-name', `Onboarding Person ${run}`);
await cmPage.fill('#person-email', email);
await drawer.getByLabel('Lab Associate', { exact: true }).check();
await drawer.getByRole('button', { name: 'Add person' }).click();
const code = cmPage.locator('code[aria-label="Temporary password"]');
await code.waitFor();
const temporary = (await code.textContent())?.trim() ?? '';
ok('the one-time temporary password is shown to the CM', /^[A-Za-z0-9_-]{22}$/.test(temporary));
ok(
  'it says it is shown only once',
  (await cmPage.locator('text=This is shown only once.').count()) === 1,
);
await cmPage.getByRole('button', { name: 'I have given it to them' }).click();

const personPage = await (
  await browser.newContext({ viewport: { width: 1440, height: 900 } })
).newPage();
await personPage.goto(`${BASE}/sign-in`);
await personPage.fill('#email', email);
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
  (await personPage.locator('text=Use at least 12 characters.').count()) >= 1,
);
const chosen = `my own passphrase ${run}`;
await personPage.fill('#next', chosen);
await personPage.fill('#confirm', chosen);
await personPage.click('button[type=submit]');
await personPage.waitForURL('**/sign-in?reason=role');
ok(
  'after setting it, a Lab Associate is refused the Central Manager area with a plain message',
  (await personPage.locator('text=This part of the portal is for the Central Manager.').count()) ===
    1,
);
const api = await personPage.request.get(`${BASE}/api/v1/home`);
ok(`direct API call to a CM endpoint is refused (${api.status()})`, api.status() === 403);

// The temporary password no longer works.
const fresh = await (await browser.newContext()).newPage();
await fresh.goto(`${BASE}/sign-in`);
await fresh.fill('#email', email);
await fresh.fill('#password', temporary);
await fresh.click('button[type=submit]');
await fresh.waitForSelector('text=Email or password is incorrect');
ok('the temporary password stops working once replaced', true);

await browser.close();
console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED');
process.exit(failures ? 1 : 0);
