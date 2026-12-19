import { chromium } from 'playwright';
import path from 'node:path';

const base = process.env.BASE || 'http://127.0.0.1:4361';
const corpus = path.resolve('.scratch/pdf-edge-corpus/files');
const browser = await chromium.launch();
for (const [label, vp] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport: vp });
  await page.goto(`${base}/app/pdf-inspector/`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `.scratch/pdf-audit/pdf-inspector/app-empty-${label}.png`, fullPage: true });
  await page.setInputFiles('#wb-pdf-inspector-file', path.join(corpus, 'mixed-sizes.pdf'));
  await page.waitForSelector('button.wb-run-btn:visible');
  await page.waitForSelector('[data-wb-preview] canvas', { timeout: 15000 });
  await page.locator('button.wb-run-btn').click();
  await page.waitForFunction(() => document.querySelector('[data-wb-output]')?.innerText.includes('Pages'));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `.scratch/pdf-audit/pdf-inspector/result-mixed-sizes-${label}.png`, fullPage: true });
  // measure table overflow
  const m = await page.evaluate(() => {
    const wrap = document.querySelector('[data-wb-output] .wb-table-wrap');
    const panel = document.querySelector('.converter-panel');
    return {
      wrapScroll: wrap ? { scrollWidth: wrap.scrollWidth, clientWidth: wrap.clientWidth } : null,
      panel: panel ? { scrollWidth: panel.scrollWidth, clientWidth: panel.clientWidth } : null,
      bodyScroll: document.documentElement.scrollWidth, vw: window.innerWidth,
    };
  });
  console.log(label, JSON.stringify(m));
  await page.close();
}
await browser.close();
