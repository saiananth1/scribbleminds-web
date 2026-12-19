import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
const events = [];
page.on('console', (m) => m.type() === 'error' && events.push('console: ' + m.text()));
page.on('pageerror', (e) => events.push('pageerror: ' + e.message));

for (const file of [
  'tests/fixtures/examples/pdf-to-pdfa/meeting.pdf',
  'tests/fixtures/examples/excel-to-pdf/budget.pdf',
  'tests/fixtures/examples/zip-to-pdf/apple-notes.pdf',
]) {
  await page.goto(`${BASE}/app/pdf-size-analyzer/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file][data-wb-file]').setInputFiles(file);
  await page.waitForFunction(() => document.querySelector('[data-wb-output] .wb-table') || document.querySelector('[data-wb-error]:not([hidden])'), null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(300);
  const res = await page.evaluate(() => Object.fromEntries(
    [...document.querySelectorAll('[data-wb-output] .wb-table tr')].slice(1).map((tr) => [...tr.querySelectorAll('th,td')].map((c) => c.textContent?.trim())),
  ));
  console.log(file, JSON.stringify(res));
}
console.log('events:', events.length ? events : 'none');
await browser.close();
