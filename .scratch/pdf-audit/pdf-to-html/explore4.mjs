import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText ?? '')));

await page.goto(base + '/app/pdf-to-html/', { waitUntil: 'networkidle' });
await page.locator('input[type="file"]').setInputFiles(corpus + '/simple-3p.pdf');
await page.waitForTimeout(1000);
await page.getByRole('button', { name: /Convert to HTML/i }).first().click();
await page.waitForTimeout(2500);
console.log('MAIN:\n' + (await page.locator('main').innerText()).slice(0, 2200));
console.log('\nbuttons:', JSON.stringify(await page.locator('main button').allInnerTexts()));
console.log('output stage html:', (await page.locator('[data-wb-output]').innerHTML()).slice(0, 800));
console.log('anchors:', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('a[download], a[href^="blob:"]')].map((a) => ({ text: a.innerText.trim().slice(0, 60), download: a.getAttribute('download'), href: a.getAttribute('href').slice(0, 30) })))));
console.log('all data-wb*:', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-wb-output],[data-wb-error],[data-wb-file],[data-wb-result],[data-wb-download],[data-wb-meta]')].map((el) => el.tagName + '.' + el.className + ' text=' + (el.textContent || '').trim().slice(0, 120)))));
console.log('\nLOGS:', logs.length ? logs.join('\n') : '(none)');
await page.screenshot({ path: '.scratch/pdf-audit/pdf-to-html/result-state.png', fullPage: true });
await browser.close();
