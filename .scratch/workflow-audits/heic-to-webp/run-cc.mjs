import { chromium } from 'playwright-core';
import fs from 'node:fs';

const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/workflow-audits/heic-to-webp';
const browser = await chromium.launch({
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const log = (m) => console.log(m);
try {
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 900 } });
  const cc = await ctx.newPage();
  await cc.goto('https://cloudconvert.com/heic-to-webp', { waitUntil: 'load', timeout: 45000 });
  await cc.waitForTimeout(2500);
  // describe the file input
  const info = await cc.locator('input[type="file"]').first().evaluate((el) => ({
    accept: el.getAttribute('accept'), multiple: el.multiple, hidden: el.hidden,
    display: getComputedStyle(el).display, id: el.id, name: el.name,
  })).catch((e) => 'ERR ' + String(e).slice(0, 200));
  log('CC input info: ' + JSON.stringify(info));
  // proper file-chooser flow: click first "Select File", intercept chooser
  try {
    const [chooser] = await Promise.all([
      cc.waitForEvent('filechooser', { timeout: 15000 }),
      cc.getByRole('button', { name: /select file/i }).first().click({ timeout: 15000 }),
    ]);
    log('CHOOSER opened, multiple=' + chooser.isMultiple());
    await chooser.setFiles('/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/still.heic');
    log('chooser files set');
  } catch (e) { log('CHOOSER FLOW FAILED: ' + String(e).slice(0, 300)); }
  for (let i = 0; i < 4; i++) {
    await cc.waitForTimeout(5000);
    log(`t+${(i + 1) * 5}s url: ` + cc.url());
    const btns = await cc.getByRole('button').allTextContents().catch(() => []);
    log('buttons: ' + JSON.stringify(btns.map((t) => t.trim()).filter(Boolean).slice(0, 30)));
    const main = await cc.locator('main').first().innerText().catch(() => '(no main)');
    log('main text: ' + JSON.stringify(main.slice(0, 500)));
  }
  await cc.waitForTimeout(6000);
  log('CC url: ' + cc.url());
  const body = (await cc.locator('body').textContent().catch(() => '') || '').replace(/\s+/g, ' ');
  log('CC body (1200): ' + body.slice(0, 1200));
  await cc.screenshot({ path: OUT + '/cc-03-chooser-upload.png' });
  log('SHOT cc-03');
  // look for convert/download/add-more controls
  const btns = await cc.getByRole('button').allTextContents().catch(() => []);
  log('CC buttons now: ' + JSON.stringify(btns.map((t) => t.trim()).filter(Boolean).slice(0, 30)));
  await ctx.close();
} finally {
  await browser.close();
}
log('DONE2');
