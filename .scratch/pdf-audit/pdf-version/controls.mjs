import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const ROOT = '/Users/sai/Documents/Scribbleminds';
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const OUT = path.join(ROOT, '.scratch/pdf-audit/pdf-version');

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} :: ${r.failure()?.errorText}`));
const report = {};

await page.goto(`${BASE}/app/pdf-version/`);
await page.locator('input[type=file]').first().setInputFiles(path.join(CORPUS, 'simple-3p.pdf'));
await page.locator('.wb-table').waitFor({ timeout: 25000 });
await page.waitForTimeout(800);

// Preview toolbar controls
report.previewButtons = await page.locator('[data-wb-preview] button:visible').evaluateAll((els) => els.map((e) => ({ text: (e.textContent || '').trim(), aria: e.getAttribute('aria-label'), pressed: e.getAttribute('aria-pressed'), disabled: e.disabled })));
const zoomState = async () => page.evaluate(() => {
  const stage = document.querySelector('[data-wb-preview] .preview-pages') || document.querySelector('[data-wb-preview]');
  const el = document.querySelector('[data-wb-preview] .preview-paper') || document.querySelector('[data-wb-preview] canvas');
  const zoomLabel = [...document.querySelectorAll('[data-wb-preview] *')].map((e) => e.textContent || '').find((t) => /^\d+%$/.test(t.trim()));
  return { transform: el ? getComputedStyle(el).transform : null, width: el ? el.getBoundingClientRect().width : null, zoomLabel };
});
report.zoomInitial = await zoomState();
await page.locator('[data-wb-preview] button:visible', { hasText: '+' }).first().click();
await page.waitForTimeout(400);
report.zoomAfterPlus = await zoomState();
await page.locator('[data-wb-preview] button:visible', { hasText: '−' }).first().click();
await page.waitForTimeout(400);
report.zoomAfterMinus = await zoomState();
await page.locator('[data-wb-preview] button:visible', { hasText: 'Fit' }).first().click();
await page.waitForTimeout(400);
report.zoomAfterFit = await zoomState();

// Run button re-run
await page.locator('[data-wb-run]').click();
await page.waitForTimeout(2500);
report.rerun = { rows: await page.locator('.wb-table tr').count(), status: await page.locator('[data-wb-status]').innerText().catch(() => '') };

// Upload again opens chooser, replace with a different file
const chooserPromise = page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null);
await page.locator('[data-upload-again]:visible').click();
const chooser = await chooserPromise;
report.uploadAgainOpenedChooser = Boolean(chooser);
if (chooser) {
  await chooser.setFiles(path.join(CORPUS, 'twelve-pages.pdf'));
  await page.waitForTimeout(3000);
  report.afterReplace = { rows: (await page.locator('.wb-table tr').allInnerTexts()).map((r) => r.replace(/\t/g, ' | ').slice(0, 70)) };
}

// Protected file: capture producer row and any console noise
await page.goto(`${BASE}/app/pdf-version/`);
await page.locator('input[type=file]').first().setInputFiles(path.join(CORPUS, 'protected.pdf'));
await page.locator('.wb-table').waitFor({ timeout: 25000 });
await page.waitForTimeout(800);
report.protected = { rows: await page.locator('.wb-table tr').allInnerTexts(), meta: await page.locator('[data-wb-meta]').innerText() };
await page.screenshot({ path: path.join(OUT, 'shots', 'protected-desktop.png'), fullPage: true });

// Then choose a normal file in the same session
await page.locator('input[type=file]').first().setInputFiles(path.join(CORPUS, 'one-page.pdf'));
await page.waitForTimeout(2500);
report.afterProtectedToNormal = { rows: (await page.locator('.wb-table tr').allInnerTexts()).map((r) => r.replace(/\t/g, ' | ').slice(0, 70)), error: await page.locator('[data-wb-error]').innerText().catch(() => '') };

// Landing page at both viewports
for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
  const c = await browser.newContext({ viewport });
  const p = await c.newPage();
  const l = [];
  p.on('console', (m) => { if (m.type() === 'error') l.push(`console.error: ${m.text()}`); });
  p.on('pageerror', (e) => l.push(`pageerror: ${e.message}`));
  await p.goto(`${BASE}/pdf-tools/pdf-version/`, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1000);
  const overflow = await p.evaluate(() => ({ vw: document.documentElement.clientWidth, sw: document.documentElement.scrollWidth, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 }));
  const controls = await p.locator('form button:visible, form input:visible, form a:visible, [data-wb-preview] button:visible').evaluateAll((els) => els.map((e) => `${e.tagName.toLowerCase()}${e.type ? `[${e.type}]` : ''} ${(e.textContent || '').trim().slice(0, 30)}`));
  await p.screenshot({ path: path.join(OUT, 'shots', `landing-${viewport.width}.png`), fullPage: true });
  // select a file on the landing page too
  await p.locator('input[type=file]').first().setInputFiles(path.join(CORPUS, 'mixed-sizes.pdf'));
  await p.waitForTimeout(3200);
  const rows = await p.locator('.wb-table tr').allInnerTexts().catch(() => []);
  const overflowAfter = await p.evaluate(() => ({ vw: document.documentElement.clientWidth, sw: document.documentElement.scrollWidth, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 }));
  await p.screenshot({ path: path.join(OUT, 'shots', `landing-after-file-${viewport.width}.png`), fullPage: true });
  report[`landing-${viewport.width}`] = { overflow, overflowAfter, controls, rows: rows.slice(0, 4), logs: l };
  await c.close();
}

report.console = logs;
console.log(JSON.stringify(report, null, 2));
fs.writeFileSync(path.join(OUT, 'controls.json'), JSON.stringify(report, null, 2));
await browser.close();
