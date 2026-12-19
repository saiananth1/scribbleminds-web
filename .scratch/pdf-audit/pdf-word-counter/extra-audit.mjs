import { chromium } from '@playwright/test';

const BASE = process.env.BASE || 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-word-counter';
const browser = await chromium.launch();
const report = {};

function wire(page, bucket) {
  page.on('console', m => { if (m.type() === 'error') bucket.push(`console.error: ${m.text().slice(0, 300)}`); });
  page.on('pageerror', e => bucket.push(`pageerror: ${e.message.slice(0, 300)}`));
  page.on('requestfailed', r => bucket.push(`requestfailed: ${r.url().slice(-90)} ${r.failure()?.errorText}`));
}

async function state(page) {
  return page.evaluate(() => {
    const err = document.querySelector('[data-wb-error]');
    const meta = document.querySelector('[data-wb-meta]');
    const table = document.querySelector('table.wb-table');
    const rows = table ? [...table.rows].map(r => [...r.cells].map(c => c.textContent).join('|')) : null;
    return {
      stage: document.querySelector('form[data-workbench-tool]')?.dataset.wbStage,
      error: err && !err.hidden ? err.textContent : null,
      meta: meta?.hidden ? null : meta?.textContent,
      rowCount: rows?.length ?? 0,
      total: rows?.at(-1) ?? null,
      preview: document.querySelector('[data-generic-meta]')?.textContent ?? null,
    };
  });
}

// ── landing route demo ────────────────────────────────────────────────────
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const logs = [];
  wire(page, logs);
  await page.goto(`${BASE}/pdf-tools/pdf-word-counter/`, { waitUntil: 'networkidle' });
  await page.setInputFiles('input[data-wb-file]', `${CORPUS}/simple-3p.pdf`);
  await page.waitForSelector('table.wb-table', { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1000);
  report.landingRun = { ...(await state(page)), logs };
  await page.screenshot({ path: `${OUT}/landing-run.png`, fullPage: false });
  await page.close();
}

// ── app reset control ────────────────────────────────────────────────────
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const logs = [];
  wire(page, logs);
  await page.goto(`${BASE}/app/pdf-word-counter/`, { waitUntil: 'networkidle' });
  await page.setInputFiles('input[data-wb-file]', `${CORPUS}/twelve-pages.pdf`);
  await page.waitForSelector('table.wb-table', { timeout: 30000 });
  await page.waitForTimeout(600);
  const before = await state(page);
  await page.click('[data-app-reset]');
  await page.waitForTimeout(800);
  const after = await state(page);
  report.reset = { before, after, logs };
  await page.screenshot({ path: `${OUT}/reset-after.png`, fullPage: false });
  await page.close();
}

// ── protected then valid recovery ────────────────────────────────────────
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const logs = [];
  wire(page, logs);
  await page.goto(`${BASE}/app/pdf-word-counter/`, { waitUntil: 'networkidle' });
  await page.setInputFiles('input[data-wb-file]', `${CORPUS}/protected.pdf`);
  await page.waitForSelector('[data-wb-error]:not([hidden])', { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(1200);
  const protectedState = await state(page);
  const previewPlaceholder = await page.evaluate(() => document.querySelector('[data-wb-preview]')?.textContent?.trim().slice(0, 200));
  await page.setInputFiles('input[data-wb-file]', `${CORPUS}/one-page.pdf`);
  await page.waitForSelector('table.wb-table', { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(800);
  report.protectedRecovery = { protectedState, previewPlaceholder, after: await state(page), logs };
  await page.screenshot({ path: `${OUT}/protected.png`, fullPage: false });
  await page.close();
}

// ── mobile interaction ──────────────────────────────────────────────────
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const logs = [];
  wire(page, logs);
  await page.goto(`${BASE}/app/pdf-word-counter/`, { waitUntil: 'networkidle' });
  await page.setInputFiles('input[data-wb-file]', `${CORPUS}/tables.pdf`);
  await page.waitForSelector('table.wb-table', { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1000);
  const wrap = await page.evaluate(() => {
    const w = document.querySelector('.wb-table-wrap');
    const t = document.querySelector('table.wb-table');
    if (!w || !t) return null;
    return { wrapClient: w.clientWidth, wrapScroll: w.scrollWidth, tableWidth: t.getBoundingClientRect().width, pageScroll: document.documentElement.scrollWidth, vw: innerWidth };
  });
  report.mobileRun = { ...(await state(page)), wrap, logs };
  await page.screenshot({ path: `${OUT}/mobile-tables.png`, fullPage: true });
  await page.close();
}

console.log(JSON.stringify(report, null, 1));
await browser.close();
