// Explore the split-pdf app DOM on the shared test server.
import { chromium } from 'playwright';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '.scratch/pdf-edge-corpus/files';

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('console', (m) => console.log('CONSOLE', m.type(), m.text()));
page.on('pageerror', (e) => console.log('PAGEERROR', String(e)));
page.on('requestfailed', (r) => console.log('REQFAILED', r.url(), r.failure()?.errorText));
await page.goto(`${BASE}/app/split-pdf/`);

const dump = async (label) => {
  const data = await page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const form = q('form[data-browser-tool]');
    return {
      formFound: !!form,
      formOuter: form ? form.outerHTML.slice(0, 6000) : null,
    };
  });
  console.log('===', label, '===');
  console.log(JSON.stringify(data, null, 2));
};
await dump('initial');

// load simple-3p
const chooserTrigger = page.getByRole('button', { name: 'Choose PDF', exact: true });
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), chooserTrigger.click()]);
await chooser.setFiles(path.resolve(`${CORPUS}/simple-3p.pdf`));
await page.waitForTimeout(2500);
console.log('=== after load ===');
console.log('status:', await page.locator('[data-status]').innerText().catch(() => 'n/a'));
console.log('assist hidden:', await page.locator('[data-split-assist]').isHidden().catch(() => 'n/a'));
const assist = await page.evaluate(() => document.querySelector('[data-split-assist]')?.innerHTML ?? null);
console.log('ASSIST HTML:', assist?.slice(0, 8000));
console.log('preview:', await page.locator('[data-split-preview]').innerText().catch(() => 'n/a'));
console.log('breaks text:', (await page.locator('[data-split-breaks]').innerText().catch(() => 'n/a')).slice(0, 800));
console.log('controls:', await page.locator('[data-controls]').innerText().catch(() => 'n/a'));
await page.screenshot({ path: '.scratch/pdf-audit/split-pdf/shots/explore-desktop.png', fullPage: true });
await browser.close();
