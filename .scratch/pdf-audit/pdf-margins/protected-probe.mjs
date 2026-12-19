import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
const OUT = '.scratch/pdf-audit/pdf-margins/out';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true })).newPage();
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`console.${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));

// 1. protect simple-3p.pdf with pdf-restrict
await page.goto('http://127.0.0.1:4361/app/pdf-restrict/');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.locator('input[type=password]').first().fill('secret123');
await page.locator('[data-wb-run]:visible').first().click();
await page.waitForFunction(() => !!document.querySelector('a[download]') || (document.querySelector('[data-wb-error]') && !document.querySelector('[data-wb-error]').hidden), { timeout: 60000 });
console.log('restrict error:', await page.locator('[data-wb-error]:visible').innerText().catch(() => ''));
if (await page.locator('a[download]').count()) {
  const [d] = await Promise.all([page.waitForEvent('download'), page.locator('a[download]').first().click()]);
  await writeFile(`${OUT}/simple-3p-restricted.pdf`, await readFile(await d.path()));
  console.log('protected copy saved');
}

// 2. feed it to pdf-margins
await page.goto('http://127.0.0.1:4361/app/pdf-margins/');
await page.locator('input[type=file]').first().setInputFiles(`${OUT}/simple-3p-restricted.pdf`);
await page.locator('input[name=margin]').fill('10');
await page.locator('[data-wb-run]:visible').first().click();
await page.waitForFunction(() => !!document.querySelector('a[download]') || (document.querySelector('[data-wb-error]') && !document.querySelector('[data-wb-error]').hidden), { timeout: 60000 });
console.log('margins error:', await page.locator('[data-wb-error]:visible').innerText().catch(() => ''));
console.log('margins meta:', await page.locator('[data-wb-meta]').first().innerText().catch(() => ''));
if (await page.locator('a[download]').count()) {
  const [d] = await Promise.all([page.waitForEvent('download'), page.locator('a[download]').first().click()]);
  await writeFile(`${OUT}/simple-3p-restricted-margined.pdf`, await readFile(await d.path()));
  console.log('margined protected output saved');
}
console.log('logs:', logs.join('\n'));
await browser.close();
