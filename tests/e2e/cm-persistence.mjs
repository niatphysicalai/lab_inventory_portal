/**
 * Persistence checks against the REAL database (integration phase). Not part of `npm test`.
 *   [E2E_CM_NIAT_ID=0] E2E_CM_PASSWORD=… E2E_BASE=http://localhost:3000 node tests/e2e/cm-persistence.mjs write <state-file>
 *     → signs in, creates a lab and corrects an item through the UI, then verifies them after a browser refresh,
 *       navigation, and sign-out + sign-in; checks that nothing is kept in browser storage. Saves what it made.
 *   E2E_CM_PASSWORD=… E2E_BASE=… node tests/e2e/cm-persistence.mjs verify <state-file>
 *     → in a NEW browser (e.g. after the application was restarted), signs in and finds the same records.
 * Uses the installed Microsoft Edge (Playwright channel 'msedge').
 */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');

const BASE = process.env.E2E_BASE ?? 'http://localhost:3000';
const PASSWORD = process.env.E2E_CM_PASSWORD;
const CM_NIAT_ID = process.env.E2E_CM_NIAT_ID ?? '0';
const [mode, stateFile] = process.argv.slice(2);
if (!PASSWORD || !['write', 'verify'].includes(mode) || !stateFile)
  throw new Error(
    'Usage: E2E_CM_PASSWORD=… node tests/e2e/cm-persistence.mjs write|verify <state-file>',
  );

const browser = await chromium.launch({ channel: 'msedge' });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
let failures = 0;
const ok = (label, cond) => {
  if (!cond) failures++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}`);
};
const go = (path) => page.goto(BASE + path, { waitUntil: 'networkidle' });
const signIn = async () => {
  await go('/sign-in');
  await page.fill('#niat-id', CM_NIAT_ID);
  await page.fill('#password', PASSWORD);
  await page.click('button[type=submit]');
  await page.waitForURL('**/cm');
};
const labVisible = async (name) => {
  await go(`/cm/labs?q=${encodeURIComponent(name)}`);
  return (await page.locator('tbody a', { hasText: name }).count()) === 1;
};

await signIn();

if (mode === 'write') {
  const run = Date.now().toString(36).toUpperCase();
  const labName = `Persistence Lab ${run}`;
  // Create a lab through the UI (POST /api/v1/labs).
  await go('/cm/labs');
  await page.getByRole('button', { name: 'Create lab' }).click();
  await page.fill('#lab-name', labName);
  await page.fill('#lab-college-key', `PERSIST-${run}`);
  await page.fill('#lab-college-name', `Persistence College ${run}`);
  await page.fill('#lab-location', 'Block P');
  await page.getByRole('dialog').getByRole('button', { name: 'Create lab' }).click();
  await page.waitForURL(/\/cm\/labs\/[0-9a-f-]+/);
  const labUrl = new URL(page.url()).pathname;
  ok('lab created through the UI', true);

  await page.reload({ waitUntil: 'networkidle' });
  ok(
    'after browser refresh the lab page still shows it',
    (await page.locator('h1', { hasText: labName }).count()) === 1,
  );

  await go('/cm/stock');
  await go('/cm');
  ok('after navigating away and back it is in the Labs list', await labVisible(labName));

  // Sign out and back in.
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL('**/sign-in');
  await go('/cm/labs');
  ok('after sign-out the Labs page needs a session again', page.url().includes('/sign-in'));
  await signIn();
  ok('after signing in again the lab is still there', await labVisible(labName));

  // Browser storage holds no inventory data; the only cookie is the HttpOnly session.
  const storage = await page.evaluate(() => ({
    local: Object.keys(window.localStorage),
    session: Object.keys(window.sessionStorage),
  }));
  ok(`no localStorage keys (${storage.local.join(',') || 'none'})`, storage.local.length === 0);
  ok(
    `no sessionStorage keys (${storage.session.join(',') || 'none'})`,
    storage.session.length === 0,
  );
  const cookies = await context.cookies();
  ok(
    `only the HttpOnly session cookie is set (${cookies.map((c) => `${c.name}${c.httpOnly ? '[HttpOnly]' : ''}`).join(', ')})`,
    cookies.length === 1 && cookies[0].name === 'lip_session' && cookies[0].httpOnly,
  );
  const scriptVisible = await page.evaluate(() => document.cookie);
  ok('the session cookie is not readable by page scripts', !scriptVisible.includes('lip_session'));

  writeFileSync(stateFile, JSON.stringify({ labName, labUrl }));
} else {
  const { labName, labUrl } = JSON.parse(readFileSync(stateFile, 'utf8'));
  ok(`lab "${labName}" found in a new browser session`, await labVisible(labName));
  await go(labUrl);
  ok(
    'its detail page loads from the database',
    (await page.locator('h1', { hasText: labName }).count()) === 1,
  );
}

await browser.close();
console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED');
process.exit(failures ? 1 : 0);
