import { chromium } from 'playwright';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
await page.locator('input[type=file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-extract-odd-even/decrypted-content.pdf');
await page.locator('select[name=parity]').waitFor({ state: 'visible' });
await page.locator('[data-wb-run]').click();
await page.waitForFunction(() => document.querySelector('[data-wb-meta]')?.textContent.trim() || document.querySelector('[data-wb-error]')?.textContent.trim(), undefined, { timeout: 60000 });
console.log('decrypted twin: meta=', JSON.stringify(await page.locator('[data-wb-meta]').innerText()), 'err=', JSON.stringify(await page.locator('[data-wb-error]').innerText()));
await browser.close();
