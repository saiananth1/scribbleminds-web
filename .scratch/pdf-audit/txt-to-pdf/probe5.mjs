import { chromium } from '@playwright/test';

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const log = [];
page.on('console', (m) => { if (m.type() === 'error') log.push(`console: ${m.text()}`); });
page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));

async function goto() {
  await page.goto(BASE + '/app/txt-to-pdf/', { waitUntil: 'load' });
  await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
}
async function convert() {
  await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
  await page.waitForFunction(() => document.querySelector('[data-results] a[download]') || document.querySelector('[data-error]')?.textContent?.trim(), null, { timeout: 120_000 });
  return {
    error: (await page.locator('[data-error]').first().textContent())?.trim() ?? '',
    links: await page.locator('[data-results] a[download]').count(),
  };
}

// Keyboard flow.
await goto();
await page.getByRole('button', { name: 'Choose TXT', exact: true }).focus();
const focused = await page.evaluate(() => document.activeElement?.textContent?.trim());
const chooser = page.waitForEvent('filechooser');
await page.keyboard.press('Enter');
await (await chooser).setFiles({ name: 'keyboard.txt', mimeType: 'text/plain', buffer: Buffer.from('keyboard\n') });
const kb = await convert();
console.log('keyboard:', JSON.stringify({ focused, ...kb }));

// Export As + print on a 50-page result.
await goto();
const chooser2 = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose TXT', exact: true }).click();
await (await chooser2).setFiles({ name: 'fifty.txt', mimeType: 'text/plain', buffer: Buffer.from(Array.from({ length: 2400 }, (_, i) => `Line ${i + 1}`).join('\n')) });
const fifty = await convert();
console.log('fifty:', JSON.stringify(fifty));
if (fifty.links) {
  await page.getByRole('button', { name: 'Export As' }).click();
  await page.getByRole('menuitem', { name: 'Image (.jpg)' }).click();
  await page.waitForTimeout(3000);
  console.log('export-50:', JSON.stringify({
    errorText: (await page.locator('[data-error]').first().textContent())?.trim() ?? '',
    statusText: (await page.locator('[data-status]').first().textContent())?.trim() ?? '',
  }));
  await page.getByRole('button', { name: /Print result/ }).click();
  await page.waitForTimeout(3000);
  console.log('print-50:', JSON.stringify({
    errorText: (await page.locator('[data-error]').first().textContent())?.trim() ?? '',
    statusText: (await page.locator('[data-status]').first().textContent())?.trim() ?? '',
  }));
}

console.log('log:', log);
await browser.close();
