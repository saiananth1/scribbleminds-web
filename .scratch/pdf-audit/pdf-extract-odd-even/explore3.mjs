import { chromium } from 'playwright';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('console', (m) => console.log('CONSOLE', m.type(), m.text()));
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
await page.locator('input[type=file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.locator('select[name=parity]').selectOption('odd');
await page.locator('[data-wb-run]').click();
await page.locator('[data-wb-meta]').waitFor({ timeout: 60000 });
console.log('meta:', JSON.stringify(await page.locator('[data-wb-meta]').innerText()));
console.log('actions:', JSON.stringify(await page.locator('[data-wb-actions]').innerText()));
console.log('links:', await page.locator('[data-wb-actions] a').evaluateAll(as => as.map(a => ({ text: a.textContent.trim(), href: a.getAttribute('href')?.slice(0, 80), download: a.getAttribute('download') }))));
const [download] = await Promise.all([
  page.waitForEvent('download'),
  page.locator('[data-wb-actions] a').first().click(),
]);
console.log('download name:', download.suggestedFilename(), 'path:', await download.path());
await browser.close();
