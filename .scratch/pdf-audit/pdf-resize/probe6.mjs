import { chromium } from '@playwright/test';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('console', (m) => console.log('CONSOLE', m.type(), m.text().slice(0, 300)));
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
page.on('requestfailed', (r) => console.log('REQFAILED', r.url(), r.failure()?.errorText));
await page.goto(base + '/pdf-tools/pdf-resize/', { waitUntil: 'networkidle' });
await page.locator('#wb-pdf-resize-file').setInputFiles(`${corpus}/simple-3p.pdf`);
await page.selectOption('#wb-pdf-resize-paper', 'a5');
await page.locator('[data-wb-run]').click();
for (let i = 0; i < 12; i++) {
  await page.waitForTimeout(1000);
  const s = await page.evaluate(() => ({
    out: document.querySelector('[data-wb-output]')?.innerHTML?.slice(0, 500),
    err: document.querySelector('[data-wb-error]')?.textContent,
    errHidden: document.querySelector('[data-wb-error]')?.hidden,
    status: document.querySelector('[data-wb-status]')?.textContent,
    runLabel: document.querySelector('[data-wb-run]')?.textContent,
    runDisabled: document.querySelector('[data-wb-run]')?.disabled,
  }));
  console.log(i, JSON.stringify(s));
  if (s.out) break;
}
await browser.close();
