import fs from 'node:fs';
import { chromium } from 'playwright';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';

GlobalWorkerOptions.workerSrc = new URL('../../../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href;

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
await form.locator('input[type=file]').setInputFiles('.scratch/pdf-edge-corpus/files/twelve-pages.pdf');
await page.waitForTimeout(1200);

for (const perPage of ['4', '2', '4']) {
  await form.locator('select#wb-pdf-n-up-perPage').selectOption(perPage);
  await form.locator('[data-wb-run]').click();
  await page.waitForTimeout(2500);
  const meta = (await form.locator('[data-wb-meta]').textContent()).trim();
  const link = form.locator('[data-wb-actions] a').first();
  const [dl] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const target = `.scratch/pdf-audit/pdf-n-up/rerun-${perPage}up.pdf`;
  await dl.saveAs(target);
  const task = getDocument({ data: new Uint8Array(fs.readFileSync(target)), disableWorkerRendering: true });
  const doc = await task.promise;
  console.log(`perPage=${perPage} meta="${meta}" sheets=${doc.numPages}`);
  await task.destroy();
}
console.log('LOGS:', logs.length ? logs.join('\n') : '(none)');
await browser.close();
