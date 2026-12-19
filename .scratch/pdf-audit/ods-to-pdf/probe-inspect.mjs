// Quick inspection of the ods-to-pdf app workspace DOM/controls before the full audit.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const BASE = 'http://127.0.0.1:4361';
const FIX = '/Users/sai/Documents/Scribbleminds/tests/fixtures/office';
const ODS_MIME = 'application/vnd.oasis.opendocument.spreadsheet';

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(60_000);
const log = { console: [], pageErrors: [], failedRequests: [] };
page.on('console', (msg) => log.console.push(`[${msg.type()}] ${msg.text()}`));
page.on('pageerror', (err) => log.pageErrors.push(String(err)));
page.on('requestfailed', (req) => log.failedRequests.push(`${req.method()} ${req.url()} :: ${req.failure()?.errorText}`));

const visibleControls = () => page.evaluate(() => [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"])')]
  .filter((el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0; })
  .map((el) => `${el.tagName.toLowerCase()}[${(el.getAttribute('aria-label') || el.textContent || el.name || '').trim().replace(/\s+/g, ' ').slice(0, 60)}]${el.disabled ? '(disabled)' : ''}`));

try {
  await page.goto(`${BASE}/app/ods-to-pdf/`, { waitUntil: 'networkidle' });
  console.log('URL', page.url(), 'TITLE', await page.title(), 'COI', await page.evaluate(() => self.crossOriginIsolated));
  console.log('INITIAL CONTROLS', await visibleControls());
  console.log('APP RESET COUNT', await page.locator('[data-app-reset]').count());

  await page.locator('input[type=file]').first().setInputFiles(`${FIX}/ledger.ods`);
  await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
  await page.waitForTimeout(1500);
  console.log('SELECTED CONTROLS', await visibleControls());
  console.log('WORKSPACE TEXT', (await page.locator('[data-generic-workspace]').innerText()).replace(/\s+/g, ' ').slice(0, 800));
  console.log('META', await page.locator('[data-generic-meta]').innerText());
  console.log('RUN', { disabled: await page.locator('[data-run]').isDisabled(), text: await page.locator('[data-run]').innerText() });
  console.log('CLEAR VISIBLE', await page.locator('[data-clear]').isVisible());
  console.log('UPLOAD AGAIN VISIBLE', await page.locator('[data-upload-again]').isVisible());

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  console.log('MOBILE OVERFLOW', await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth })));
  await page.screenshot({ path: new URL('./shots/inspect-mobile-selected.png', import.meta.url).pathname, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: new URL('./shots/inspect-desktop-selected.png', import.meta.url).pathname, fullPage: true });
  console.log('LOG', JSON.stringify({ pageErrors: log.pageErrors, failedRequests: log.failedRequests, consoleErrors: log.console.filter((m) => m.startsWith('[error]')).slice(0, 10) }, null, 2));
} catch (error) {
  console.log('ERROR', String(error).slice(0, 3000));
  await page.screenshot({ path: new URL('./shots/inspect-error.png', import.meta.url).pathname, fullPage: true }).catch(() => {});
} finally {
  await context.close();
  await browser.close();
}
