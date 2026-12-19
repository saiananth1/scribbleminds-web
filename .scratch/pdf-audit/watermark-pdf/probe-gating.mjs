// Edge probe: run-button gating (no file, cleared file, whitespace-only + Enter).
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
page.on('pageerror', (e) => logs.push(e.message));
await page.goto(`${BASE}/app/watermark-pdf/`, { waitUntil: 'networkidle' });
console.log('no file -> run disabled:', await page.locator('[data-run]').isDisabled());

await page.locator('input[type=file]').setInputFiles(`${CORPUS}/one-page.pdf`);
await page.waitForFunction(() => document.querySelector('[data-generic-preview] .preview-paper'), null, { timeout: 20000 });
await page.locator('input[name=text]').fill('DRAFT');
await page.waitForTimeout(300);
console.log('file + text -> run disabled:', await page.locator('[data-run]').isDisabled());

await page.locator('button:has-text("Clear selection")').first().click().catch((e) => console.log('clear click:', e.message.split('\n')[0]));
await page.waitForTimeout(400);
console.log('after clear -> run disabled:', await page.locator('[data-run]').isDisabled(), 'files:', JSON.stringify(await page.locator('[data-files]').textContent()));

await page.locator('input[type=file]').setInputFiles(`${CORPUS}/one-page.pdf`);
await page.waitForFunction(() => document.querySelector('[data-generic-preview] .preview-paper'), null, { timeout: 20000 });
await page.locator('input[name=text]').fill('   ');
await page.waitForTimeout(300);
console.log('whitespace -> run disabled:', await page.locator('[data-run]').isDisabled());
await page.locator('input[name=text]').press('Enter');
await page.waitForTimeout(1500);
const state = await page.evaluate(() => ({
  error: document.querySelector('[data-error]')?.textContent?.trim(),
  resultsHidden: document.querySelector('[data-results]')?.hidden,
  status: document.querySelector('[data-status]')?.textContent?.trim(),
  busy: document.querySelector('form')?.getAttribute('aria-busy'),
}));
console.log('whitespace + Enter:', JSON.stringify(state));
console.log('LOGS', JSON.stringify(logs));
await page.close();
await browser.close();
