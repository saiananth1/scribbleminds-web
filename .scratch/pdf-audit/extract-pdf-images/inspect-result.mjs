import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch({ executablePath: process.env.CHROME_HEADLESS });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
await page.goto('http://127.0.0.1:4361/app/extract-pdf-images/', { waitUntil: 'networkidle' });

await page.locator('input[type=file]').setInputFiles(`${corpus}/images.pdf`);
await page.waitForTimeout(500);
console.log('AFTER PICK BUTTONS:', await page.getByRole('button').allInnerTexts());
console.log('AFTER PICK LINKS:', await page.getByRole('link', { includeHidden: false }).allInnerTexts());
console.log('TEXT:', (await page.locator('main').innerText()).slice(0, 900));

await page.getByRole('button', { name: 'Extract JPEGs' }).click();
await page.waitForTimeout(1500);
console.log('AFTER RUN BUTTONS:', await page.getByRole('button').allInnerTexts());
const linkTexts = await page.getByRole('link').allInnerTexts();
console.log('AFTER RUN LINKS:', linkTexts);
console.log('MAIN TEXT:', (await page.locator('main').innerText()).slice(0, 1200));
console.log('ERRORS:', errors);
await page.screenshot({ path: '.scratch/pdf-audit/extract-pdf-images/app-result-images-1440.png', fullPage: true });
await browser.close();
