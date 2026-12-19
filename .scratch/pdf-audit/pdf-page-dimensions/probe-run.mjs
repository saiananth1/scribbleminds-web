import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText ?? '')));

await page.goto(base + '/app/pdf-page-dimensions/', { waitUntil: 'networkidle' });
await page.locator('[data-wb-file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/mixed-sizes.pdf');
await page.waitForTimeout(3000);
const main = page.locator('main');
console.log('MAIN TEXT:\n' + (await main.innerText()).slice(0, 3000));
console.log('--- tables ---');
console.log(JSON.stringify(await page.locator('table').evaluateAll((tables) => tables.map((t) => [...t.rows].map((r) => [...r.cells].map((c) => c.textContent.trim())))) , null, 1));
console.log('--- buttons now ---', JSON.stringify(await page.getByRole('button').allInnerTexts()));
console.log('LOGS:', logs.length ? logs.join('\n') : '(none)');
await page.screenshot({ path: '.scratch/pdf-audit/pdf-page-dimensions/probe-mixed.png', fullPage: true });
await browser.close();
