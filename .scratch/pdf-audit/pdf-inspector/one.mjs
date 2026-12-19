import { chromium } from 'playwright';
import path from 'node:path';

const base = process.env.BASE || 'http://127.0.0.1:4361';
const corpus = path.resolve('.scratch/pdf-edge-corpus/files');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE ERROR:', m.text()); });
page.on('pageerror', e => console.log('PAGEERROR:', e.message));
page.on('requestfailed', r => console.log('REQFAIL:', r.url(), r.failure()?.errorText));
await page.goto(`${base}/app/pdf-inspector/`, { waitUntil: 'networkidle' });
await page.setInputFiles('#wb-pdf-inspector-file', path.join(corpus, 'simple-3p.pdf'));
await page.waitForTimeout(500);
// find visible buttons
const btns = await page.locator('button:visible').evaluateAll(els => els.map(e => ({ text: e.innerText.trim(), cls: e.className, disabled: e.disabled })));
console.log('buttons after file:', JSON.stringify(btns, null, 1));
await page.getByRole('button', { name: /Inspect PDF/i }).click();
await page.waitForTimeout(1500);
const result = await page.evaluate(() => {
  const stage = document.querySelector('[data-wb-output]');
  const meta = document.querySelector('[data-wb-meta]');
  const actions = document.querySelector('[data-wb-actions]');
  return {
    stageText: stage?.innerText,
    meta: meta?.textContent,
    metaHidden: meta?.hasAttribute('hidden'),
    actions: actions?.innerHTML?.slice(0, 800),
    error: document.querySelector('[data-wb-error]')?.textContent,
    errorHidden: document.querySelector('[data-wb-error]')?.hasAttribute('hidden'),
    stageHtml: stage?.innerHTML?.slice(0, 1200),
  };
});
console.log(JSON.stringify(result, null, 1));
await page.screenshot({ path: '.scratch/pdf-audit/pdf-inspector/simple-3p-desktop.png', fullPage: true });
await browser.close();
