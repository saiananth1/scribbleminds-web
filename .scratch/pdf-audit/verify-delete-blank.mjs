import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
async function run(file, mode, pages) {
  await page.goto('http://127.0.0.1:4361/app/pdf-delete-blank/');
  await page.locator('input[type=file]').first().setInputFiles(file);
  await page.waitForTimeout(1200);
  if (mode) await page.locator('[name=mode]').selectOption(mode).catch(() => {});
  if (pages !== undefined) await page.locator('[name=pages]').fill(pages).catch(() => {});
  const started = Date.now();
  await page.locator('[data-run]:visible, [data-wb-run]:visible').first().click().catch(() => {});
  await page.waitForTimeout(800);
  const err = (await page.locator('[role=alert], .wb-error, [data-wb-error], .pdf-error').allInnerTexts()).join(' ').trim();
  const meta = await page.locator('[data-wb-meta], .pdf-result-summary, [data-summary]').first().innerText().catch(() => '');
  console.log(file.split('/').pop(), mode ?? 'blank', pages ?? '', `(${Date.now() - started}ms)`, '->', JSON.stringify(err.slice(0, 100)) || JSON.stringify(meta));
}
await run('.scratch/pdf-edge-corpus/files/twelve-pages.pdf', 'ranges', '1-10000000000');
await run('.scratch/pdf-edge-corpus/files/protected.pdf', null);
await run('.scratch/pdf-edge-corpus/files/protected.pdf', 'ranges', '999');
await browser.close();
