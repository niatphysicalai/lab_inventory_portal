import { chromium } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const account = JSON.parse(await readFile(path.join(root, '.data/browser-test-account.json'), 'utf8'));
const output = path.join(root, 'generated-artifacts/portal-verification');
await mkdir(output, { recursive: true });
const origin = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ?? execFileSync('which', ['chromium'], { encoding: 'utf8' }).trim(),
  args: ['--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
  await page.goto(`${origin}/sign-in`);
  await page.getByLabel('Email', { exact: true }).fill(account.email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/cm');
  await page.getByRole('heading', { name: 'Home', exact: true }).waitFor();
  await page.screenshot({ path: path.join(output, 'home.jpg') });
  console.info('PASS real session sign-in and Home');

  for (const route of [
    '/cm/stock', '/cm/labs', '/cm/people', '/cm/incoming', '/cm/transfers',
    '/cm/problems', '/cm/audits', '/cm/settings/checklist', '/cm/stock/upload',
    '/cm/send', '/cm/transfers/new',
  ]) {
    // Exercise the client router where a visible link exists; deep links otherwise.
    const link = page.locator(`a[href="${route}"]`).first();
    if (await link.isVisible()) await link.click();
    else await page.goto(origin + route);
    await page.locator('#main h1').waitFor();
    if (await page.getByText('Something went wrong', { exact: true }).count())
      throw new Error(`Error view at ${route}`);
    console.info(`PASS ${route}: ${await page.locator('#main h1').innerText()}`);
    if (route === '/cm/stock') await page.screenshot({ path: path.join(output, 'stock.jpg') });
  }
  await page.goto(`${origin}/cm/labs`);
  await page.locator('#main h1').waitFor();
  const addLab = page.getByRole('button', { name: 'Add lab', exact: true });
  if (await addLab.count()) {
    await addLab.click();
    await page.getByRole('dialog').waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    console.info('PASS create lab drawer opened and dismissed without saving');
  }
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.waitForURL('**/sign-in');
  await page.goto(`${origin}/cm`);
  await page.waitForURL('**/sign-in');
  await page.getByRole('heading', { name: 'Sign in', exact: true }).waitFor();
  if (errors.length) throw new Error(errors.join('\n'));
  console.info('PASS sign-out, protected route redirect, and no browser exceptions');
} finally {
  await browser.close();
}
