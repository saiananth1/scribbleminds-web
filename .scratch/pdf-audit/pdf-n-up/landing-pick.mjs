import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`[console.error] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
page.on('requestfailed', (r) => logs.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`));

await page.goto(`${BASE}/pdf-tools/pdf-n-up/`, { waitUntil: 'networkidle' });
const input = page.locator('input[type=file]').first();
console.log('landing file inputs:', await page.locator('input[type=file]').count());
await input.setInputFiles('.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.waitForTimeout(2500);
console.log('url after landing pick:', page.url());
const form = page.locator('form[data-wb-slug="pdf-n-up"]');
if (await form.count()) {
  console.log('stage:', await form.getAttribute('data-wb-stage'));
  console.log('preview pages:', await form.locator('[data-wb-preview] .preview-page').count());
  console.log('file label:', await form.locator('[data-wb-file-label]').textContent());
}
await page.screenshot({ path: '.scratch/pdf-audit/pdf-n-up/landing-pick-navigates.png' });
console.log('LOGS:', logs.length ? logs.join('\n') : '(none)');
await browser.close();
