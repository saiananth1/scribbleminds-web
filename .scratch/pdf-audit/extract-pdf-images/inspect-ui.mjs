import { chromium } from 'playwright';

const browser = await chromium.launch({ executablePath: process.env.CHROME_HEADLESS });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
await page.goto('http://127.0.0.1:4361/app/extract-pdf-images/', { waitUntil: 'networkidle' });
console.log('TITLE:', await page.title());
console.log('H1:', await page.locator('h1').allInnerTexts());
console.log('BUTTONS:', await page.getByRole('button').allInnerTexts());
console.log('LINKS:', await page.getByRole('link').allInnerTexts());
console.log('INPUTS:', await page.locator('input').evaluateAll((els) => els.map((e) => ({ type: e.type, name: e.name, accept: e.accept, hidden: e.hidden, aria: e.getAttribute('aria-label') }))));
console.log('TEXT:', (await page.locator('main').innerText()).slice(0, 1200));
console.log('ERRORS:', errors);
await page.screenshot({ path: '.scratch/pdf-audit/extract-pdf-images/app-empty-1440.png', fullPage: true });
await browser.close();
