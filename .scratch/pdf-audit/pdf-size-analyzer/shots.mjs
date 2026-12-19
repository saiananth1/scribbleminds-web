import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();

for (const [name, viewport] of [
  ['desktop', { width: 1440, height: 1000 }],
  ['mobile', { width: 390, height: 844 }],
]) {
  const ctx = await browser.newContext({ viewport, isMobile: name === 'mobile', hasTouch: name === 'mobile' });
  const page = await ctx.newPage();
  const events = [];
  page.on('console', (m) => m.type() === 'error' && events.push('console: ' + m.text()));
  page.on('pageerror', (e) => events.push('pageerror: ' + e.message));
  await page.goto(`${BASE}/app/pdf-size-analyzer/`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `.scratch/pdf-audit/pdf-size-analyzer/shots/state-empty-${name}.png`, fullPage: true });
  await page.locator('input[type=file][data-wb-file]').setInputFiles(`${CORPUS}/images.pdf`);
  await page.waitForFunction(() => document.querySelector('[data-wb-output] .wb-table'), null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(600);
  await page.screenshot({ path: `.scratch/pdf-audit/pdf-size-analyzer/shots/state-result-${name}.png`, fullPage: true });
  await page.locator('input[type=file][data-wb-file]').setInputFiles(`${CORPUS}/corrupt.pdf`);
  await page.waitForFunction(() => document.querySelector('[data-wb-error]:not([hidden])'), null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(600);
  await page.screenshot({ path: `.scratch/pdf-audit/pdf-size-analyzer/shots/state-error-${name}.png`, fullPage: true });
  console.log(name, 'events:', events.length ? events : 'none');
  await ctx.close();
}
await browser.close();
