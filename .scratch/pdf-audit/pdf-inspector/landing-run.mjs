import { chromium } from 'playwright';
import path from 'node:path';

const base = process.env.BASE || 'http://127.0.0.1:4361';
const corpus = path.resolve('.scratch/pdf-edge-corpus/files');
const browser = await chromium.launch();
for (const [label, vp] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport: vp });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto(`${base}/pdf-tools/pdf-inspector/`, { waitUntil: 'networkidle' });
  await page.setInputFiles('#wb-pdf-inspector-file', path.join(corpus, 'tables.pdf'));
  await page.waitForSelector('button.wb-run-btn:visible');
  await page.locator('button.wb-run-btn').click();
  await page.waitForFunction(() => document.querySelector('[data-wb-output]')?.innerText.includes('Pages'), null, { timeout: 15000 });
  const out = await page.locator('[data-wb-output]').innerText();
  const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: innerWidth }));
  console.log(label, '| pages line:', out.split('\n').slice(0, 4).join(' / '), '| overflow:', JSON.stringify(overflow), '| errors:', JSON.stringify(errors));
  await page.screenshot({ path: `.scratch/pdf-audit/pdf-inspector/landing-run-${label}.png`, fullPage: true });
  await page.close();
}
await browser.close();
