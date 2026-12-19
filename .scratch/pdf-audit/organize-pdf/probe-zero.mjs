import { chromium } from '@playwright/test';
import path from 'node:path';
const BASE = 'http://127.0.0.1:4361';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/organize-pdf';
const browser = await chromium.launch({ headless: true });
const page = await (await browser.newContext()).newPage();
page.on('pageerror', (e) => console.log('pageerror', String(e)));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('console', m.type(), m.text()); });
await page.goto(BASE + '/app/organize-pdf/');
const choose = page.getByRole('button', { name: 'Choose PDF', exact: true });
await choose.waitFor();
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), choose.click()]);
await chooser.setFiles(path.join(OUT, 'zero-pages.pdf'));
for (let i = 0; i < 6; i += 1) {
  await new Promise((r) => setTimeout(r, 2000));
  console.log(i, JSON.stringify({
    status: (await page.locator('[data-status]').first().textContent()).trim(),
    error: (await page.locator('[data-error]').first().textContent()).trim(),
    rows: await page.locator('[data-list] > li').count(),
    controlsHidden: await page.locator('[data-controls]').first().evaluate((el) => el.hidden),
  }));
}
await browser.close();
