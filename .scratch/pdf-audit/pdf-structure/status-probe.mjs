import { chromium } from 'playwright';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:4361/app/pdf-structure/', { waitUntil: 'networkidle' });
await page.evaluate(() => {
  window.__statusLog = [];
  const el = document.querySelector('[data-wb-status]');
  new MutationObserver(() => window.__statusLog.push({ t: performance.now().toFixed(0), text: el.textContent })).observe(el, { childList: true, characterData: true, subtree: true });
  const tbl = document.querySelector('[data-wb-output]');
  new MutationObserver(() => window.__statusLog.push({ t: performance.now().toFixed(0), output: tbl.children.length })).observe(tbl, { childList: true });
});
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.waitForTimeout(2500);
console.log(JSON.stringify(await page.evaluate(() => window.__statusLog), null, 0));
await browser.close();
