// Post-conversion controls: download menu, Export As, print, trash, Show more, Start over.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const BASE = 'http://127.0.0.1:4361';
const OUT = new URL('./', import.meta.url).pathname;
const FIX = '/Users/sai/Documents/Scribbleminds/tests/fixtures/office';
const MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const consoleErrors = [], pageErrors = [], failedRequests = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('requestfailed', (r) => failedRequests.push(`${r.method()} ${r.url()} :: ${r.failure()?.errorText}`));

async function convertDeck() {
  await page.goto(BASE + '/app/powerpoint-to-pdf/', { waitUntil: 'networkidle' });
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PowerPoint', exact: true }).click();
  await (await picker).setFiles({ name: 'deck.pptx', mimeType: MIME, buffer: await readFile(`${FIX}/deck.pptx`) });
  await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
  await page.getByRole('button', { name: 'Convert PowerPoint to PDF', exact: true }).click();
  await page.getByRole('link', { name: /Download PDF/ }).waitFor({ state: 'visible', timeout: 420000 });
}
const visibleControls = () => page.evaluate(() => [...document.querySelectorAll('button, a[href], input, [role=button], [role=menuitem]')]
  .filter((el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0; })
  .map((el) => `${el.tagName.toLowerCase()}[${(el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60)}]${el.disabled ? '(disabled)' : ''}`).join(' | '));

await convertDeck();
console.log('after convert:', await visibleControls());

// Download dropdown arrow
const downloadGroup = page.locator('button, [role=button]').filter({ has: page.locator('svg') });
const arrow = page.getByRole('button', { name: /more download|download options|open download|toggle/i }).first();
if (await arrow.isVisible().catch(() => false)) {
  await arrow.click();
  await page.waitForTimeout(300);
  console.log('download menu:', await visibleControls());
  await page.screenshot({ path: `${OUT}shots/result-download-menu.png` });
  await page.keyboard.press('Escape');
} else {
  // The arrow is the button with no accessible name next to Download PDF
  const btns = page.locator('button');
  const count = await btns.count();
  for (let i = 0; i < count; i++) {
    const t = (await btns.nth(i).innerText().catch(() => '')) || (await btns.nth(i).getAttribute('aria-label')) || '';
    console.log(`button ${i}: "${t.trim().replace(/\s+/g, ' ')}"`);
  }
}

// Export As
const exportBtn = page.getByRole('button', { name: /Export As/ }).first();
if (await exportBtn.isVisible().catch(() => false)) {
  await exportBtn.click();
  await page.waitForTimeout(300);
  console.log('export menu:', await visibleControls());
  await page.screenshot({ path: `${OUT}shots/result-export-menu.png` });
  await page.keyboard.press('Escape');
}

// Print (stub window.print)
await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
const printBtn = page.getByRole('button', { name: /print/i }).first();
if (await printBtn.isVisible().catch(() => false)) {
  await printBtn.click();
  await page.waitForTimeout(300);
  console.log('print called:', await page.evaluate(() => window.__printed));
}

// Show more
const showMore = page.getByRole('button', { name: /Show more/ }).first();
if (await showMore.isVisible().catch(() => false)) {
  await showMore.click();
  await page.waitForTimeout(300);
  console.log('after Show more:', await visibleControls());
}

// Trash / delete result
const trash = page.getByRole('button', { name: /delete|remove|trash/i }).first();
if (await trash.isVisible().catch(() => false)) {
  await trash.click();
  await page.waitForTimeout(500);
  console.log('after trash:', (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 250));
  await page.screenshot({ path: `${OUT}shots/result-after-trash.png` });
}

// Start over
const startOver = page.getByRole('button', { name: /Start over/ }).first();
if (await startOver.isVisible().catch(() => false)) {
  await startOver.click();
  await page.waitForTimeout(500);
  console.log('after Start over:', (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 250));
}

console.log('consoleErrors:', consoleErrors.length);
console.log('pageErrors:', JSON.stringify(pageErrors));
console.log('failedRequests:', JSON.stringify(failedRequests));
await context.close();
await browser.close();
