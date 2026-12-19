import { chromium } from 'playwright';

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
const events = [];
page.on('console', (m) => m.type() === 'error' && events.push('console: ' + m.text()));
page.on('pageerror', (e) => events.push('pageerror: ' + e.message));
await page.goto('http://127.0.0.1:4361/app/pdf-size-analyzer/', { waitUntil: 'networkidle' });
await page.locator('input[type=file][data-wb-file]').setInputFiles('.scratch/pdf-audit/pdf-size-analyzer/embedded-font-objstm.pdf');
await page.waitForFunction(() => document.querySelector('[data-wb-output] .wb-table'), null, { timeout: 20000 });
await page.waitForTimeout(800);
const panel = page.locator('.wb-pdf-result').first();
console.log(await panel.innerText());
await panel.screenshot({ path: '.scratch/pdf-audit/pdf-size-analyzer/shots/font-count-objstm.png' });
console.log('events:', events.length ? events : 'none');
await browser.close();
