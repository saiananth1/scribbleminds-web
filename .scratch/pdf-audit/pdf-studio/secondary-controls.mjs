// Secondary controls on the pdf-studio result state: Upload again, Export As, reset/trash.
import { chromium } from 'playwright';
import path from 'node:path';

const ROOT = '/Users/sai/Documents/Scribbleminds';
const BASE = 'http://127.0.0.1:4361';
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text().slice(0, 200)}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${String(e).slice(0, 200)}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url().slice(0, 160)} ${r.failure()?.errorText ?? ''}`));
await page.goto(`${BASE}/app/pdf-studio/`, { waitUntil: 'load' });
await page.locator('input[data-wb-file]').setInputFiles(path.join(CORPUS, 'simple-3p.pdf'));
await page.waitForTimeout(800);
await page.locator('[data-wb-run]').click();
await page.waitForFunction(() => document.querySelector('[data-wb-actions] a[download]'), null, { timeout: 20000 });

// Upload again -> file chooser should open; choose rotated.pdf.
const [chooser] = await Promise.all([
  page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null),
  page.getByRole('button', { name: /Upload again/ }).first().click(),
]);
console.log('upload-again chooser:', Boolean(chooser));
if (chooser) {
  await chooser.setFiles(path.join(CORPUS, 'rotated.pdf'));
  await page.waitForTimeout(900);
  console.log('file label after reupload:', await page.locator('[data-wb-file-label]').innerText().catch(() => ''));
  console.log('stale download after reupload:', await page.locator('[data-wb-actions] a[download]').count());
  await page.locator('[data-wb-run]').click();
  await page.waitForTimeout(1200);
  console.log('meta after rerun:', await page.locator('[data-wb-meta]').innerText().catch(() => ''));
}

// Export As menu.
const exportBtn = page.getByRole('button', { name: /Export As/ }).first();
console.log('export button:', await exportBtn.count());
if (await exportBtn.count()) {
  await exportBtn.click();
  await page.waitForTimeout(300);
  const menu = await page.evaluate(() => [...document.querySelectorAll('[role=menu] [role=menuitem], .compress-menu-item, [data-export-option]')].map((el) => el.textContent.trim()).filter(Boolean));
  console.log('export menu items:', menu);
  await page.keyboard.press('Escape');
}

// Trash/reset icon.
const reset = page.locator('[data-wb-actions] button').filter({ has: page.locator('svg') });
console.log('action icon buttons:', await reset.count());
const titles = await reset.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') || e.title || e.className));
console.log('titles:', titles);
console.log('logs:', logs);
await browser.close();
