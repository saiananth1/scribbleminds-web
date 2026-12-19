// Run one extra fixture (embedded TrueType font) through the tool and print the table.
import { chromium } from 'playwright';

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
const issues = [];
page.on('console', (m) => { if (m.type() === 'error') issues.push('console.error: ' + m.text()); });
page.on('pageerror', (e) => issues.push('pageerror: ' + String(e)));
await page.goto('http://127.0.0.1:4361/app/pdf-fonts/', { waitUntil: 'domcontentloaded' });
await page.locator('input[type=file]').waitFor({ state: 'attached' });
await page.locator('input[type=file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-fonts/embedded-arial.pdf');
await page.waitForTimeout(3000);
const out = await page.evaluate(() => ({
  rows: [...document.querySelectorAll('[data-wb-output] table tr')].map((tr) => [...tr.querySelectorAll('th,td')].map((c) => c.textContent.trim())),
  meta: (() => { const e = document.querySelector('[data-wb-meta]'); return e && !e.hasAttribute('hidden') ? e.textContent.trim() : ''; })(),
  err: (() => { const e = document.querySelector('[data-wb-error]'); return e && !e.hasAttribute('hidden') ? e.textContent.trim() : ''; })(),
}));
console.log(JSON.stringify(out, null, 2));
console.log('issues:', JSON.stringify(issues));
await page.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-fonts/shot-embedded-arial-1440.png', fullPage: true });
await ctx.close();
await browser.close();
