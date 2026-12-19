// Probe a single split run and inspect result DOM.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const OUT = '.scratch/pdf-audit/split-pdf';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE-ERR', m.text()); });
page.on('pageerror', (e) => console.log('PAGEERROR', String(e)));
await page.goto(`${BASE}/app/split-pdf/`);
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose PDF', exact: true }).click()]);
await chooser.setFiles(path.resolve(`${CORPUS}/simple-3p.pdf`));
await page.locator('[data-split-breaks] button').first().waitFor();
console.log('mode', await page.locator('select[name=mode]').inputValue());
await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
await page.locator('[data-result-list] a').first().waitFor({ timeout: 60000 });
console.log('summary:', await page.locator('[data-result-summary]').innerText().catch(() => 'n/a'));
console.log('results hidden:', await page.locator('[data-results]').isHidden());
console.log('zip visible:', await page.getByRole('button', { name: /Download all/ }).isVisible());
const links = page.locator('[data-result-list] a');
const n = await links.count();
console.log('links', n);
for (let i = 0; i < n; i++) {
  const [dl] = await Promise.all([page.waitForEvent('download'), links.nth(i).click()]);
  const f = path.join(OUT, 'downloads', `probe-${i}-${dl.suggestedFilename()}`);
  await dl.saveAs(f);
  const doc = await PDFDocument.load(fs.readFileSync(f));
  console.log(i, dl.suggestedFilename(), 'pages:', doc.getPageCount(), 'aria:', await links.nth(i).getAttribute('aria-label'));
}
console.log('result list text:', (await page.locator('[data-result-list]').innerText()).slice(0, 1000));
await page.screenshot({ path: `${OUT}/shots/probe-results.png`, fullPage: true });
await browser.close();
