import { chromium } from 'playwright';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('console', (m) => console.log('CONSOLE', m.type(), m.text()));
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
await page.locator('input[type=file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.waitForTimeout(500);
console.log('--- after upload ---');
console.log(await page.locator('input, select, button, a, [data-wb-run], [data-wb-meta], [data-wb-error], [data-wb-actions]').evaluateAll((els) =>
  els.filter(e => e.offsetParent !== null || e.tagName === 'SELECT').map((e) => `${e.tagName.toLowerCase()} type=${e.getAttribute('type') || ''} name=${e.getAttribute('name') || ''} text=${(e.textContent || '').trim().slice(0, 70)} visible=${e.offsetParent !== null}`)
));
await page.screenshot({ path: '.scratch/pdf-audit/pdf-extract-odd-even/app-staged.png', fullPage: true });
const [download] = await Promise.all([
  page.waitForEvent('download'),
  (async () => {
    await page.locator('[data-wb-run]').click();
    await page.locator('[data-wb-meta]').waitFor();
  })(),
]);
console.log('download name:', download.suggestedFilename());
await page.waitForTimeout(500);
console.log('meta:', await page.locator('[data-wb-meta]').innerText());
console.log(await page.locator('[data-wb-actions]').innerText());
console.log(await page.locator('[data-wb-actions]').evaluate((e) => e.innerHTML.slice(0, 1500)));
await page.screenshot({ path: '.scratch/pdf-audit/pdf-extract-odd-even/app-done.png', fullPage: true });
await browser.close();
