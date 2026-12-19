import { chromium } from 'playwright';
import path from 'node:path';

const base = process.env.BASE || 'http://127.0.0.1:4361';
const corpus = path.resolve('.scratch/pdf-edge-corpus/files');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', m => logs.push(`${m.type()}: ${m.text()}`));
page.on('pageerror', e => logs.push('pageerror: ' + e.message));
page.on('requestfailed', r => logs.push(`reqfail: ${r.url()} ${r.failure()?.errorText}`));

await page.goto(`${base}/app/pdf-inspector/`, { waitUntil: 'networkidle' });
await page.setInputFiles('#wb-pdf-inspector-file', path.join(corpus, 'twelve-pages.pdf'));
await page.waitForSelector('button.wb-run-btn:visible');
await page.waitForTimeout(5000);
const preview = await page.evaluate(() => {
  const el = document.querySelector('[data-wb-preview]');
  return { html: el?.innerHTML.slice(0, 3000), canvases: el?.querySelectorAll('canvas').length, imgs: el?.querySelectorAll('img').length };
});
console.log(JSON.stringify(preview, null, 1));
console.log('LOGS:', JSON.stringify(logs, null, 1));
await page.screenshot({ path: '.scratch/pdf-audit/pdf-inspector/preview-debug.png', fullPage: true });
await browser.close();
