// Recovery, duplicate-id and result-state sanity checks.
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const CORPUS = new URL('../../pdf-edge-corpus/files/', import.meta.url).pathname;
const OUT = new URL('.', import.meta.url).pathname;
const log = [];
const errors = [];
const rec = (name, value) => { log.push({ name, value }); console.log(name, '=>', JSON.stringify(value)); };

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

await page.goto(`${BASE}/app/crop-pdf-pages/`, { waitUntil: 'networkidle' });
await page.addStyleTag({ content: 'astro-dev-toolbar{display:none !important}' }).catch(() => {});

// Duplicate element ids.
rec('duplicate-ids', await page.evaluate(() => {
  const seen = new Map();
  for (const el of document.querySelectorAll('[id]')) seen.set(el.id, (seen.get(el.id) ?? 0) + 1);
  return [...seen.entries()].filter(([, n]) => n > 1);
}));

// Corrupt then valid recovery.
await page.locator('[data-picker]').setInputFiles(`${CORPUS}/corrupt.pdf`);
await page.waitForTimeout(1500);
rec('corrupt-state', { error: await page.locator('[data-error]').textContent(), rows: await page.locator('[data-list] > li').count() });
await page.locator('[data-picker]').setInputFiles(`${CORPUS}/simple-3p.pdf`);
await page.waitForSelector('[data-list] > li', { timeout: 20000 });
await page.waitForTimeout(500);
rec('recovered-state', { error: await page.locator('[data-error]').textContent(), status: await page.locator('[data-status]').textContent(), rows: await page.locator('[data-list] > li').count() });

// Replace the file twice in a row through Upload again.
for (let i = 0; i < 2; i++) {
  const chooser = page.waitForEvent('filechooser');
  await page.locator('[data-pdf-reupload]').click();
  await (await chooser).setFiles(`${CORPUS}/simple-3p.pdf`);
  await page.waitForTimeout(1200);
  rec(`same-file-upload-${i + 1}`, { status: await page.locator('[data-status]').textContent(), rows: await page.locator('[data-list] > li').count() });
}

// Result state: one artifact -> zip hidden, export/print/delete visible.
await page.locator('[data-margin="top"]').fill('10');
await page.locator('[data-run]').click();
await page.waitForSelector('[data-downloads] a[download]');
await page.waitForTimeout(400);
rec('result-visibility', await page.evaluate(() => {
  const vis = (el) => Boolean(el && !el.hidden && el.offsetParent !== null);
  const zip = document.querySelector('.pdf-result-zip');
  return {
    zipVisible: vis(zip),
    zipHiddenAttr: zip?.hidden,
    exportVisible: vis([...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Export As')),
    printVisible: vis([...document.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') || '').startsWith('Print result'))),
    deleteVisible: vis([...document.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') || '').startsWith('Delete result'))),
    startOverVisible: vis([...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Start over')),
    downloadLabel: document.querySelector('[data-downloads] a')?.getAttribute('aria-label'),
    appliedText: document.querySelector('[data-crop-applied]')?.textContent,
    summaryText: document.querySelector('[data-result-summary]')?.textContent,
  };
}));

// Accessible names for the main controls.
rec('aria', await page.evaluate(() => ({
  marginInputs: [...document.querySelectorAll('[data-margin]')].map(i => i.closest('label')?.textContent.trim().replace(/\s+/g, ' ') || i.getAttribute('aria-label')),
  handles: [...document.querySelectorAll('[data-crop-handle]')].map(b => b.getAttribute('aria-label')?.slice(0, 40)),
  run: document.querySelector('[data-run]')?.textContent.trim(),
  stage: document.querySelector('[data-stage]')?.getAttribute('aria-label'),
})));

await page.screenshot({ path: `${OUT}sanity-result.png` });
await browser.close();
await writeFile(`${OUT}08-sanity.json`, JSON.stringify({ log, errors }, null, 2));
console.log('ERRORS:', errors);
