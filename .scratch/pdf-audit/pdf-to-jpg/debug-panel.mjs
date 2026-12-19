import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.goto('http://127.0.0.1:4361/app/pdf-to-jpg/');
await page.locator('input[data-file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/twelve-pages.pdf');
await page.waitForFunction(() => document.querySelector('[data-run]') && !document.querySelector('[data-run]').disabled);
await page.locator('[data-run]').click();
await page.waitForFunction(() => document.querySelector('[data-results]')?.hidden === false, null, { timeout: 120000 });
const panel = page.locator('.converter-panel');
await panel.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-to-jpg/shots/twelve-panel.png' });
const results = page.locator('[data-results]');
await results.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-to-jpg/shots/twelve-results.png' });
const rowsInfo = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('[data-result-list] > li')];
  return rows.map((r) => {
    const cs = getComputedStyle(r);
    const b = r.getBoundingClientRect();
    return { display: cs.display, visibility: cs.visibility, opacity: cs.opacity, h: Math.round(b.height), w: Math.round(b.width) };
  });
});
console.log(rowsInfo.map((r, i) => `${i + 1}:${r.display}/${r.visibility}/${r.opacity} ${r.w}x${r.h}`).join('\n'));
await browser.close();
