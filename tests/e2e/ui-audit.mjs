/**
 * UI/UX + accessibility inspection of the running app against the development seed (UI/UX audit phase).
 *   [E2E_CM_NIAT_ID=0] E2E_CM_PASSWORD=… [E2E_BASE=http://localhost:3000] node tests/e2e/ui-audit.mjs <outDir> <label>
 * For 31 Central Manager screens at 1280×800, 1366×768, 1440×900 and 1920×1080: screenshots, horizontal
 * scroll, overflowing cells, sub-12px text, axe-core (WCAG 2.1 A/AA + best practice) at 1440; then keyboard
 * focus on Home, dialog focus and form errors (Create lab), and the Home → holder search path.
 * Record ids below come from the development seed (src/mocks/fixtures.ts). Read-only: creates no data.
 */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const AXE = require.resolve('axe-core/axe.min.js');

const BASE = process.env.E2E_BASE ?? 'http://localhost:3000';
const PASSWORD = process.env.E2E_CM_PASSWORD;
const CM_NIAT_ID = process.env.E2E_CM_NIAT_ID ?? '0';
const [OUT, LABEL = 'before'] = process.argv.slice(2);
mkdirSync(`${OUT}/${LABEL}`, { recursive: true });

const ID = {
  closing: 'a2000000-0000-4000-8000-000000000007',
  deact: 'a2000000-0000-4000-8000-000000000016',
  active: 'a2000000-0000-4000-8000-000000000008',
  la: 'a1000000-0000-4000-8000-00000000000b',
  item: 'a3000000-0000-4000-8000-000000000003',
  handback: 'a7000000-0000-4000-8000-000000000003',
  audit: 'ac000000-0000-4000-8000-000000000001',
  student: 'a1000000-0000-4000-8000-000000000034',
};
const SCREENS = [
  ['home', '/cm'],
  ['labs', '/cm/labs'],
  ['lab-closing', `/cm/labs/${ID.closing}`],
  ['lab-active-items', `/cm/labs/${ID.active}`],
  ['lab-staff', `/cm/labs/${ID.active}?tab=staff`],
  ['lab-audits', `/cm/labs/${ID.active}?tab=audits`],
  ['lab-dayend', `/cm/labs/${ID.active}?tab=day-end`],
  ['lab-history', `/cm/labs/${ID.active}?tab=history`],
  ['lab-deactivated', `/cm/labs/${ID.deact}`],
  ['people', '/cm/people'],
  ['person', `/cm/people/${ID.la}`],
  ['replace', `/cm/people/${ID.la}/replace`],
  ['stock', '/cm/stock'],
  ['stock-flagged', '/cm/stock?status=FLAGGED'],
  ['upload', '/cm/stock/upload'],
  ['upload-one', '/cm/stock/upload?tab=one'],
  ['item', `/cm/items/${ID.item}`],
  ['send', '/cm/send'],
  ['send-open', '/cm/send?tab=open'],
  ['incoming', '/cm/incoming'],
  ['incoming-receipt', `/cm/incoming/${ID.handback}`],
  ['transfers', '/cm/requests'],
  ['transfers-decided', '/cm/transfers?tab=decided'],
  ['transfers-progress', '/cm/transfers?tab=progress'],
  ['transfer-new', '/cm/transfers/new'],
  ['problems', '/cm/problems'],
  ['audits', '/cm/audits'],
  ['audit', `/cm/audits/${ID.audit}`],
  ['dayend', '/cm/day-end'],
  ['checklist', '/cm/settings/checklist'],
  ['student', `/cm/students/${ID.student}`],
];
const VIEWPORTS = [
  [1280, 800],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
];

const browser = await chromium.launch({ channel: 'msedge' });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`));

await page.goto(`${BASE}/sign-in`);
// sign-in screen itself (signed out)
for (const [w, h] of VIEWPORTS) {
  await page.setViewportSize({ width: w, height: h });
  await page.screenshot({ path: `${OUT}/${LABEL}/sign-in-${w}.png` });
}
await page.fill('#niat-id', CM_NIAT_ID);
await page.fill('#password', PASSWORD);
await page.click('button[type=submit]');
await page.waitForURL('**/cm');

const measure = () =>
  page.evaluate(() => {
    const vis = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };
    const doc = document.documentElement;
    const main = document.querySelector('main');
    const truncated = [];
    for (const el of document.querySelectorAll('main *')) {
      if (!vis(el) || !el.textContent?.trim()) continue;
      const s = getComputedStyle(el);
      const clips =
        s.overflow === 'hidden' || s.overflowX === 'hidden' || s.textOverflow === 'ellipsis';
      if (clips && el.scrollWidth > el.clientWidth + 1 && el.children.length === 0)
        truncated.push(el.textContent.trim().slice(0, 50));
    }
    const cellOverflow = [];
    for (const td of document.querySelectorAll('main td, main th')) {
      const r = td.getBoundingClientRect();
      for (const c of td.querySelectorAll('*')) {
        const cr = c.getBoundingClientRect();
        if (cr.width && cr.right > r.right + 2) {
          cellOverflow.push(c.textContent.trim().slice(0, 40));
          break;
        }
      }
    }
    const tableScroll = [...document.querySelectorAll('main *')].filter((el) => {
      const s = getComputedStyle(el);
      return (
        (s.overflowX === 'auto' || s.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 1
      );
    }).length;
    let small = 0;
    const sizes = new Set();
    for (const el of document.querySelectorAll('body *')) {
      if (!vis(el) || el.children.length || !el.textContent?.trim()) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      sizes.add(`${fs}px/${getComputedStyle(el).fontWeight}`);
      if (fs < 12) small++;
    }
    const h1 = [...document.querySelectorAll('h1')].filter(vis).map((h) => h.textContent.trim());
    return {
      hScroll: doc.scrollWidth > window.innerWidth,
      mainOverflow: main ? main.scrollWidth > main.clientWidth + 1 : false,
      truncated: [...new Set(truncated)].slice(0, 8),
      cellOverflow: [...new Set(cellOverflow)].slice(0, 8),
      tableScroll,
      smallText: small,
      fontCombos: [...sizes].sort(),
      h1,
      contentHeight: main ? Math.round(main.scrollHeight) : 0,
    };
  });

const results = {};
for (const [name, path] of SCREENS) {
  results[name] = { path, viewports: {} };
  for (const [w, h] of VIEWPORTS) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(BASE + path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(150);
    results[name].viewports[`${w}x${h}`] = await measure();
    await page.screenshot({ path: `${OUT}/${LABEL}/${name}-${w}.png` });
    if (w === 1440)
      await page.screenshot({ path: `${OUT}/${LABEL}/${name}-1440-full.png`, fullPage: true });
  }
  // axe at 1440
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(BASE + path, { waitUntil: 'networkidle' });
  await page.addScriptTag({ path: AXE });
  results[name].axe = await page.evaluate(async () => {
    const r = await window.axe.run(document, {
      runOnly: {
        type: 'tag',
        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'],
      },
    });
    return r.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.length,
      targets: v.nodes.slice(0, 3).map((n) => n.target.join(' ')),
    }));
  });
}

// ---------- keyboard focus on Home ----------
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/cm`, { waitUntil: 'networkidle' });
const focus = [];
for (let i = 0; i < 25; i++) {
  await page.keyboard.press('Tab');
  focus.push(
    await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const s = getComputedStyle(el);
      const visible =
        (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) ||
        (s.boxShadow && s.boxShadow !== 'none');
      return {
        tag: el.tagName,
        text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30),
        visible,
      };
    }),
  );
}
await page.keyboard.press('Shift+Tab');
await page.screenshot({ path: `${OUT}/${LABEL}/focus-home.png` });

// ---------- dialog focus behaviour + form errors (Create lab) ----------
await page.goto(`${BASE}/cm/labs`, { waitUntil: 'networkidle' });
const trigger = page.getByRole('button', { name: 'Create lab' });
await trigger.focus();
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
const dlg = {};
dlg.focusInside = await page.evaluate(
  () => !!document.activeElement?.closest('dialog,[role=dialog],[role=alertdialog]'),
);
let escaped = false;
for (let i = 0; i < 30; i++) {
  await page.keyboard.press('Tab');
  if (
    !(await page.evaluate(
      () => !!document.activeElement?.closest('dialog,[role=dialog],[role=alertdialog]'),
    ))
  )
    escaped = true;
}
dlg.focusTrapped = !escaped;
await page.getByRole('dialog').getByRole('button', { name: 'Create lab' }).click();
await page.waitForTimeout(300);
dlg.errors = await page.evaluate(() =>
  [...document.querySelectorAll('[role=dialog] input, dialog input')].map((i) => ({
    id: i.id,
    invalid: i.getAttribute('aria-invalid'),
    describedBy: i.getAttribute('aria-describedby'),
    describedText: (i.getAttribute('aria-describedby') || '')
      .split(' ')
      .map((d) => document.getElementById(d)?.textContent?.trim())
      .join(' | '),
  })),
);
dlg.focusAfterSubmit = await page.evaluate(
  () => document.activeElement?.id || document.activeElement?.tagName,
);
dlg.liveRegions = await page.evaluate(() =>
  [...document.querySelectorAll('[role=alert],[aria-live]')].map(
    (e) =>
      `${e.getAttribute('role') || ''}${e.getAttribute('aria-live') || ''}:${e.textContent.trim().slice(0, 40)}`,
  ),
);
await page.screenshot({ path: `${OUT}/${LABEL}/dialog-create-lab-errors.png` });
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
dlg.closedOnEscape = !(await page.getByRole('dialog').count());
dlg.focusReturned = await page.evaluate(() =>
  document.activeElement?.textContent?.trim().slice(0, 30),
);

// ---------- three clicks: Home → holder ----------
await page.goto(`${BASE}/cm`, { waitUntil: 'networkidle' });
await page.click('#global-search'); // click 1
await page.keyboard.type('raspberry');
await page.waitForSelector('[role=listbox] [role=option]');
const holderInResults = (
  await page.locator('[role=listbox] [role=option]').first().textContent()
)?.includes('Responsible:');
await page.screenshot({ path: `${OUT}/${LABEL}/three-clicks-search.png` });

writeFileSync(
  `${OUT}/${LABEL}/results.json`,
  JSON.stringify({ results, focus, dlg, holderInResults, errors }, null, 2),
);
await browser.close();
console.log('done', Object.keys(results).length, 'screens; page errors:', errors.length);
