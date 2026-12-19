import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`[console.error] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
page.on('requestfailed', (r) => logs.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`));

await page.goto(`${BASE}/app/pdf-n-up/`, { waitUntil: 'networkidle' });
const form = page.locator('form[data-wb-slug="pdf-n-up"]');

const dump = async (label) => {
  console.log(`\n===== ${label} =====`);
  console.log('stage:', await form.getAttribute('data-wb-stage'));
  const all = await form.locator('button, a, select, input, [role=button]').evaluateAll((els) => els.map((e) => {
    const r = e.getBoundingClientRect();
    return `${e.tagName.toLowerCase()} ${e.id || ''} "${(e.textContent || '').trim().slice(0, 40)}" visible=${r.width > 0 && r.height > 0} box=${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)}x${Math.round(r.height)}`;
  }));
  console.log(all.join('\n'));
};
await dump('empty');

const fileInput = form.locator('input[type=file]');
await fileInput.setInputFiles('.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.waitForTimeout(1200);
await dump('workspace');

await form.locator('[data-wb-run]').click();
await page.waitForTimeout(2500);
await dump('result');

const zoomOut = form.locator('button', { hasText: '−' }).first();
const zoomIn = form.locator('button', { hasText: '+' }).first();
const fit = form.locator('button', { hasText: 'Fit' }).first();
console.log('\nzoom-out count', await zoomOut.count(), 'zoom-in count', await zoomIn.count(), 'fit count', await fit.count());

const exportAs = form.locator('button', { hasText: 'Export As' }).first();
if (await exportAs.count() && await exportAs.isVisible()) {
  await exportAs.click();
  await page.waitForTimeout(400);
  await dump('export-as-open');
}

console.log('\nLOGS:\n' + (logs.join('\n') || '(none)'));
await browser.close();
