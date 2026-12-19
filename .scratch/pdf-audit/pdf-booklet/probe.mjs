import { chromium } from 'playwright';

const files = process.argv.slice(2);
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`[console.error] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));

await page.goto('http://127.0.0.1:4361/app/pdf-booklet/', { waitUntil: 'networkidle' });
for (const f of files) {
  const form = page.locator('form[data-wb-slug="pdf-booklet"]');
  await form.locator('input[type=file]').setInputFiles(`.scratch/pdf-edge-corpus/files/${f}`);
  await page.waitForTimeout(800);
  await form.locator('[data-wb-run]').click();
  await page.waitForTimeout(2500);
  const err = await form.locator('[data-wb-error]').isVisible() ? await form.locator('[data-wb-error]').textContent() : '';
  const meta = await form.locator('[data-wb-meta]').isVisible() ? await form.locator('[data-wb-meta]').textContent() : '';
  const link = form.locator('[data-wb-actions] a').first();
  const hasLink = await link.count() > 0;
  console.log(`${f}: error=${JSON.stringify(err)} meta=${JSON.stringify(meta)} download=${hasLink ? await link.getAttribute('download') : 'none'}`);
  if (hasLink) {
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    await download.saveAs(`.scratch/pdf-audit/pdf-booklet/out-${f}`);
    console.log(`  saved to out-${f} (${download.suggestedFilename()})`);
  }
  // reset for next file
  await page.locator('[data-app-reset]').click();
  await page.waitForTimeout(300);
}
console.log('LOGS:\n' + (logs.join('\n') || '(none)'));
await browser.close();
