import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const ROOT = '/Users/sai/Documents/Scribbleminds';
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const FIX = path.join(ROOT, '.scratch/pdf-audit/pdf-version/fixtures');
const OUT = path.join(ROOT, '.scratch/pdf-audit/pdf-version');
const SHOTS = path.join(OUT, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const headerVersion = (file) => {
  const b = fs.readFileSync(file);
  const m = /%PDF-(\d+\.\d+)/.exec(b.subarray(0, 1024).toString('latin1'));
  return m ? m[1] : null;
};
const hasEof = (file) => {
  const b = fs.readFileSync(file);
  return b.subarray(Math.max(0, b.length - 2048)).toString('latin1').includes('%%EOF');
};

const overflowCheck = (page) => page.evaluate(() => {
  const vw = document.documentElement.clientWidth;
  const bad = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) continue;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || s.position === 'fixed') continue;
    if (r.right > vw + 1 || r.left < -1) {
      bad.push(`${el.tagName.toLowerCase()}.${String(el.className || '').split(' ').filter(Boolean).slice(0, 2).join('.')} [${Math.round(r.left)}..${Math.round(r.right)}]`);
    }
  }
  return {
    viewport: vw,
    scrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    horizontalOverflow: document.documentElement.scrollWidth > vw + 1,
    offenders: [...new Set(bad)].slice(0, 12),
  };
});

const collect = (page) => {
  const logs = [];
  const failed = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => failed.push(`${r.method()} ${r.url()} :: ${r.failure()?.errorText}`));
  return { logs, failed };
};

async function runFixture(browser, viewport, file, { shot = false } = {}) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  const { logs, failed } = collect(page);
  const name = path.basename(file);
  const result = { fixture: name, viewport: `${viewport.width}x${viewport.height}`, expectedVersion: headerVersion(file), expectedEof: hasEof(file) };
  try {
    await page.goto(`${BASE}/app/pdf-version/`, { waitUntil: 'domcontentloaded' });
    await page.locator('input[type=file]').first().setInputFiles(file);
    const table = page.locator('.wb-table');
    const err = page.locator('[data-wb-error]');
    await Promise.race([
      table.waitFor({ state: 'visible', timeout: 25000 }).catch(() => {}),
      err.waitFor({ state: 'visible', timeout: 25000 }).catch(() => {}),
    ]);
    await page.waitForTimeout(1200);
    result.error = (await err.isVisible().catch(() => false)) ? (await err.innerText()).trim() : null;
    result.meta = (await page.locator('[data-wb-meta]').innerText().catch(() => '')).trim();
    result.status = (await page.locator('[data-wb-status]').innerText().catch(() => '')).trim();
    result.rows = (await table.locator('tr').allInnerTexts().catch(() => [])).map((r) => r.replace(/\t/g, ' | '));
    result.headerVersionRow = result.rows.find((r) => r.startsWith('PDF version (header)')) ?? null;
    result.eofRow = result.rows.find((r) => r.startsWith('Has EOF marker')) ?? null;
    result.linRow = result.rows.find((r) => r.startsWith('Linearized')) ?? null;
    result.overflow = await overflowCheck(page);
    result.console = logs;
    result.failedRequests = failed;
    if (shot || result.overflow.horizontalOverflow) {
      result.screenshot = path.join(SHOTS, `${name.replace(/\.pdf$/, '')}-${viewport.width}.png`);
      await page.screenshot({ path: result.screenshot, fullPage: true });
    }
  } catch (e) {
    result.harnessError = e.message;
    result.console = logs;
    result.failedRequests = failed;
  }
  await ctx.close();
  return result;
}

const corpus = fs.readdirSync(CORPUS).filter((f) => f.endsWith('.pdf')).sort();
const extras = fs.readdirSync(FIX).filter((f) => f.endsWith('.pdf')).sort();
const browser = await chromium.launch();
const all = [];
for (const f of corpus) all.push(await runFixture(browser, { width: 1440, height: 1000 }, path.join(CORPUS, f)));
for (const f of extras) all.push(await runFixture(browser, { width: 1440, height: 1000 }, path.join(FIX, f)));
const mobile = ['simple-3p.pdf', 'protected.pdf', 'corrupt.pdf', 'linearized.pdf'];
for (const f of mobile) {
  const p = fs.existsSync(path.join(CORPUS, f)) ? path.join(CORPUS, f) : path.join(FIX, f);
  all.push(await runFixture(browser, { width: 390, height: 844 }, p));
}
await browser.close();
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(all, null, 2));
for (const r of all) {
  console.log(JSON.stringify({
    fixture: r.fixture, vp: r.viewport, expectedVersion: r.expectedVersion, versionRow: r.headerVersionRow,
    eofRow: r.eofRow, linRow: r.linRow, meta: r.meta, error: r.error, status: r.status,
    overflow: r.overflow?.horizontalOverflow, offenders: r.overflow?.offenders,
    console: r.console, failed: r.failedRequests, harnessError: r.harnessError,
  }));
}
