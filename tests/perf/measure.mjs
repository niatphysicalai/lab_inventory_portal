/**
 * QA performance measurement (2026-12-02). Runs against a QA server whose database holds only fictional seed data.
 *   [E2E_CM_NIAT_ID=0] E2E_CM_PASSWORD=… E2E_BASE=http://localhost:3000 node tests/perf/measure.mjs [--scale N] [--label text]
 * Measures API response times (sequential, warm, N samples each) and full page loads in Microsoft Edge.
 * --scale N first adds N CSV imports of 500 fictional items each through the real import endpoint.
 * Prints a JSON summary. The PRD sets no numerical performance target; these are measurements, not pass/fail.
 */
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');

const BASE = process.env.E2E_BASE ?? 'http://localhost:3000';
const PASSWORD = process.env.E2E_CM_PASSWORD;
const CM_NIAT_ID = process.env.E2E_CM_NIAT_ID ?? '0';
if (!PASSWORD) throw new Error('Set E2E_CM_PASSWORD.');
const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const SCALE = Number(arg('--scale', '0'));
const LABEL = arg('--label', SCALE ? `scaled x${SCALE}` : 'seed');
const SAMPLES = Number(arg('--samples', '20'));
const RUN = Date.now().toString(36).toUpperCase();

let cookie = '';
async function req(method, path, body, extraHeaders = {}) {
  const headers = { Origin: BASE, cookie, 'Idempotency-Key': crypto.randomUUID(), ...extraHeaders };
  let payload;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const t0 = performance.now();
  const res = await fetch(`${BASE}/api/v1${path}`, { method, headers, body: payload });
  const text = await res.text();
  const ms = performance.now() - t0;
  const setCookie = res.headers.get('set-cookie');
  if (setCookie?.startsWith('lip_session=')) cookie = setCookie.split(';')[0];
  return { status: res.status, ms, json: text ? JSON.parse(text) : null };
}

const stats = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const at = (p) => s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)];
  return {
    n: s.length,
    medianMs: +at(50).toFixed(1),
    p95Ms: +at(95).toFixed(1),
    maxMs: +s.at(-1).toFixed(1),
  };
};

async function measure(name, fn, samples = SAMPLES) {
  await fn(); // warm-up (route compilation in next dev is excluded)
  const times = [];
  for (let i = 0; i < samples; i++) {
    const r = await fn();
    if (r.status >= 400)
      throw new Error(`${name}: HTTP ${r.status} ${JSON.stringify(r.json)?.slice(0, 200)}`);
    times.push(r.ms);
  }
  return { name, ...stats(times) };
}

const csv = (rows, tag) =>
  ['Name,Quantity,Unit cost,Serial or tag number']
    .concat(
      Array.from(
        { length: rows },
        (_, i) => `QA perf part ${tag}-${i},${1 + (i % 5)},${100 + (i % 900)}.50,QA-${tag}-${i}`,
      ),
    )
    .join('\n');
const csvForm = (rows, tag, labId) => {
  const f = new FormData();
  f.append('file', new File([csv(rows, tag)], `perf-${tag}.csv`, { type: 'text/csv' }));
  if (labId) f.append('destinationLabId', labId);
  return f;
};

// Sign in as the fictional development Central Manager.
const signIn = await req('POST', '/auth/sign-in', {
  niatId: CM_NIAT_ID,
  password: PASSWORD,
});
if (signIn.status !== 200) throw new Error(`sign-in failed: ${signIn.status}`);

const labs = (await req('GET', '/labs/options')).json.data;
const activeLabs = labs.filter((l) => l.lifecycle === 'ACTIVE' && l.labAssociate);

if (SCALE > 0) {
  const t0 = performance.now();
  for (let i = 0; i < SCALE; i++) {
    const lab = activeLabs[i % activeLabs.length];
    const r = await req(
      'POST',
      '/stock/imports',
      csvForm(500, `${RUN}S${i}`, i % 2 ? lab.id : undefined),
    );
    if (r.status !== 201)
      throw new Error(`scale import ${i}: ${r.status} ${JSON.stringify(r.json).slice(0, 300)}`);
  }
  console.error(
    `scaled: ${SCALE} imports × 500 rows in ${((performance.now() - t0) / 1000).toFixed(1)} s`,
  );
}

const overview = (await req('GET', '/stock/overview')).json.data;
const firstPage = (await req('GET', '/stock?pageSize=25')).json;
const totalRows = firstPage.page?.total ?? firstPage.page?.totalCount ?? null;
const someItem = firstPage.data[0];
const itemId = someItem.itemId ?? someItem.id;
const labId = activeLabs[0].id;

const api = [];
api.push(await measure('GET /home (CM Home data)', () => req('GET', '/home')));
api.push(await measure('GET /labs (Labs list, page 1)', () => req('GET', '/labs?pageSize=25')));
api.push(
  await measure('GET /stock?q= (inventory search)', () => req('GET', '/stock?q=servo&pageSize=25')),
);
api.push(
  await measure('GET /stock?labId=&status= (filter)', () =>
    req('GET', `/stock?labId=${labId}&status=IN_LAB&pageSize=25`),
  ),
);
api.push(
  await measure('GET /stock?page=2 (pagination)', () => req('GET', '/stock?page=2&pageSize=25')),
);
api.push(
  await measure('GET /stock?page=last (deep pagination)', () =>
    req('GET', `/stock?page=${Math.max(1, Math.ceil((totalRows ?? 25) / 25))}&pageSize=25`),
  ),
);
api.push(
  await measure('GET /items/:id/history', () => req('GET', `/items/${itemId}/history?pageSize=25`)),
);
api.push(
  await measure('GET /items/:id/history?grouped=true', () =>
    req('GET', `/items/${itemId}/history?grouped=true&pageSize=25`),
  ),
);

// Shipment creation: each sample creates a 1-unit item with the Central Manager, then ships it (two real commands).
let n = 0;
api.push(
  await measure(
    'POST /shipments (1 line)',
    async () => {
      const created = await req('POST', '/items', {
        name: `QA perf ship ${RUN}-${n++}`,
        quantity: 1,
        unitCostPaise: 100,
      });
      const item = (await req('GET', `/items/${created.json.data.id}`)).json.data;
      const a = item.allocations[0];
      return req('POST', '/shipments', {
        toLabId: labId,
        lines: [{ allocationId: a.allocationId, expectedVersion: a.version, quantity: 1 }],
      });
    },
    10,
  ),
);
api.push(
  await measure(
    'POST /stock/imports/preview (500 rows)',
    () => req('POST', '/stock/imports/preview', csvForm(500, `${RUN}P`)),
    10,
  ),
);
let k = 0;
api.push(
  await measure(
    'POST /stock/imports (500 rows, saved)',
    () => req('POST', '/stock/imports', csvForm(500, `${RUN}I${k++}`)),
    5,
  ),
);

// Full page loads in Edge (server render + client hydration), warm.
const browser = await chromium.launch({ channel: 'msedge' });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addCookies([{ name: 'lip_session', value: cookie.split('=')[1], url: BASE }]);
const page = await context.newPage();
const pages = [];
for (const [name, path] of [
  ['Home /cm', '/cm'],
  ['Labs /cm/labs', '/cm/labs'],
  ['Stock /cm/stock', '/cm/stock'],
  ['Stock search', '/cm/stock?q=servo'],
  ['Item page with history', `/cm/items/${itemId}`],
  ['Lab detail', `/cm/labs/${labId}`],
]) {
  await page.goto(BASE + path, { waitUntil: 'load' });
  const times = [];
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    const res = await page.goto(BASE + path, { waitUntil: 'load' });
    if (!res || res.status() >= 400) throw new Error(`${path}: ${res?.status()}`);
    times.push(performance.now() - t0);
  }
  pages.push({ name, ...stats(times) });
}
await browser.close();

console.log(
  JSON.stringify(
    {
      label: LABEL,
      base: BASE,
      measuredAt: new Date().toISOString(),
      data: { totalUnits: overview.totalUnits, stockRows: totalRows, labs: labs.length },
      api,
      pages,
    },
    null,
    2,
  ),
);
