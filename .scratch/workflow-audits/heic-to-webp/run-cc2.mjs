import { chromium } from 'playwright-core';

const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/workflow-audits/heic-to-webp';
const FIX = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/still.heic';
const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const log = (m) => console.log(m);
try {
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 900 } });
  const cc = await ctx.newPage();
  await cc.goto('https://cloudconvert.com/heic-to-webp', { waitUntil: 'load', timeout: 45000 });
  await cc.waitForTimeout(2500);
  const [chooser] = await Promise.all([
    cc.waitForEvent('filechooser', { timeout: 15000 }),
    cc.getByRole('button', { name: /select file/i }).first().click({ timeout: 15000 }),
  ]);
  await chooser.setFiles(FIX);
  await cc.waitForTimeout(3000);
  await cc.screenshot({ path: OUT + '/cc-04-file-ready.png' });
  log('SHOT cc-04');

  // Options dialog
  await cc.getByRole('button', { name: /^options$/i }).click({ timeout: 10000 });
  await cc.waitForTimeout(2000);
  const dlg = await cc.locator('[role="dialog"]').first().innerText().catch(() => '(no dialog)');
  log('OPTIONS dialog: ' + JSON.stringify(dlg.slice(0, 1500)));
  await cc.screenshot({ path: OUT + '/cc-05-options.png' });
  log('SHOT cc-05');
  await cc.keyboard.press('Escape').catch(() => {});
  await cc.waitForTimeout(1000);

  // Convert
  await cc.getByRole('button', { name: /^convert$/i }).last().click({ timeout: 10000 }).catch(async () => {
    await cc.getByRole('button', { name: /^convert$/i }).first().click({ timeout: 10000 });
  });
  log('CONVERT clicked');
  for (let i = 0; i < 12; i++) {
    await cc.waitForTimeout(5000);
    const main = await cc.locator('main').first().innerText().catch(() => '');
    const snippet = main.replace(/\s+/g, ' ').slice(0, 400);
    log(`t+${(i + 1) * 5}s: ` + snippet);
    if (/download/i.test(main) && /ready|finished|complete|converted/i.test(main)) break;
  }
  await cc.screenshot({ path: OUT + '/cc-06-result.png' });
  log('SHOT cc-06');
  const dlBtns = await cc.getByRole('button').allTextContents().catch(() => []);
  log('final buttons: ' + JSON.stringify(dlBtns.map((t) => t.trim()).filter(Boolean).slice(0, 30)));
  const links = await cc.locator('main a').allTextContents().catch(() => []);
  log('main links: ' + JSON.stringify(links.map((t) => t.trim()).filter(Boolean).slice(0, 20)));
  // Try download if present
  const dl = cc.getByRole('button', { name: /download/i }).first();
  if (await dl.count() > 0 && await dl.isVisible().catch(() => false)) {
    try {
      const [download] = await Promise.all([
        cc.waitForEvent('download', { timeout: 30000 }),
        dl.click({ timeout: 10000 }),
      ]);
      const p = OUT + '/cc-download-' + download.suggestedFilename();
      await download.saveAs(p);
      log('CC DOWNLOAD ok: ' + download.suggestedFilename());
    } catch (e) { log('CC DOWNLOAD FAILED: ' + String(e).slice(0, 300)); }
  } else {
    log('CC download button not available');
  }
  await ctx.close();
} finally {
  await browser.close();
}
log('DONE3');
