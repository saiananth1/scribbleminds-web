import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';

const BASE = 'http://127.0.0.1:4321';
const OUT = '.scratch/pdf-audit/extract-pdf-pages';
const FIX = path.join(OUT, 'fixtures');
fs.mkdirSync(FIX, { recursive: true });

// zero-page PDF
const empty = await PDFDocument.create();
fs.writeFileSync(path.join(FIX, 'zero-pages.pdf'), await empty.save());
// 101-page PDF
const big = await PDFDocument.create();
for (let i = 0; i < 101; i++) big.addPage([300, 400]);
fs.writeFileSync(path.join(FIX, 'hundred-one-pages.pdf'), await big.save());

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const consoleErrors = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => consoleErrors.push(String(e)));
await page.goto(`${BASE}/app/extract-pdf-pages/`);
for (const name of ['zero-pages.pdf', 'hundred-one-pages.pdf']) {
  const hero = page.getByRole('button', { name: 'Choose PDF', exact: true });
  const trigger = (await hero.isVisible()) ? hero : page.locator('[data-pdf-reupload]');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), trigger.click()]);
  await chooser.setFiles(path.join(FIX, name));
  const err = page.locator('[data-error]');
  await err.waitFor({ state: 'visible' });
  console.log(name, '->', JSON.stringify(await err.innerText()));
}
console.log('consoleErrors', JSON.stringify(consoleErrors));
await browser.close();
