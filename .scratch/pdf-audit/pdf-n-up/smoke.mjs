import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[console.${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
page.on('requestfailed', (r) => logs.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`));

await page.goto(`${BASE}/app/pdf-n-up/`, { waitUntil: 'networkidle' });
const form = page.locator('form[data-wb-slug="pdf-n-up"]');
console.log('forms:', await form.count());
console.log('stage:', await form.getAttribute('data-wb-stage'));
console.log('inputs:', await form.locator('input, select, textarea, button').evaluateAll((els) => els.map((e) => `${e.tagName.toLowerCase()}${e.type ? ':' + e.type : ''} id=${e.id || ''} name=${e.getAttribute('name') || ''} text=${(e.textContent || '').trim().slice(0, 40)}`)));
await page.screenshot({ path: '.scratch/pdf-audit/pdf-n-up/smoke-app-empty.png', fullPage: false });

const fileInput = form.locator('input[type=file]');
await fileInput.setInputFiles('.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.waitForTimeout(1500);
console.log('stage after pick:', await form.getAttribute('data-wb-stage'));
console.log('error:', await form.locator('[data-wb-error]').textContent());
console.log('preview text:', (await form.locator('[data-wb-preview]').innerText()).slice(0, 400));
await page.screenshot({ path: '.scratch/pdf-audit/pdf-n-up/smoke-workspace.png', fullPage: false });

const run = form.locator('[data-wb-run]');
console.log('run visible:', await run.isVisible(), 'text:', await run.textContent());
await run.click();
await page.waitForTimeout(3000);
console.log('meta:', await form.locator('[data-wb-meta]').textContent());
console.log('actions html:', (await form.locator('[data-wb-actions]').innerHTML()).slice(0, 500));
console.log('status:', await form.locator('[data-wb-status]').textContent());
console.log('error:', await form.locator('[data-wb-error]').textContent());
await page.screenshot({ path: '.scratch/pdf-audit/pdf-n-up/smoke-result.png', fullPage: false });

const link = form.locator('[data-wb-actions] a').first();
if (await link.count()) {
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  await download.saveAs('.scratch/pdf-audit/pdf-n-up/smoke-simple-3p-2up.pdf');
  console.log('download:', download.suggestedFilename());
}

console.log('LOGS:');
console.log(logs.join('\n') || '(none)');
await browser.close();
