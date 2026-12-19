import { chromium } from 'playwright';
import path from 'node:path';
const BASE = 'http://127.0.0.1:4321';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => logs.push(`${m.type()}: ${m.text()}`));
page.on('pageerror', (e) => logs.push('pageerror: ' + String(e)));
await page.goto(`${BASE}/app/extract-pdf-pages/`);
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose PDF', exact: true }).click()]);
await chooser.setFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/extract-pdf-pages/fixtures/zero-pages.pdf');
await page.waitForTimeout(4000);
console.log(JSON.stringify({
  status: await page.locator('[data-status]').innerText(),
  error: await page.locator('[data-error]').innerText(),
  controlsHidden: await page.locator('[data-controls]').isHidden(),
  checkboxes: await page.getByRole('checkbox').count(),
  logs,
}, null, 2));
await browser.close();
