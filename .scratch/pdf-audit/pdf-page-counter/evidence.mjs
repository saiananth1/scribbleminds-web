import { chromium } from '/Users/sai/Documents/Scribbleminds/node_modules/playwright/index.mjs';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });

// Evidence 1: landing copy promising a per-page list
await page.goto('http://127.0.0.1:4361/pdf-tools/pdf-page-counter/', { waitUntil: 'networkidle' });
const steps = page.locator('#tool-start').locator('..');
await page.waitForTimeout(400);
// capture the how-to section containing the promise
const howTo = page.getByText('Read the page total plus the paper name and orientation shown for each page.', { exact: false }).first();
await howTo.scrollIntoViewIfNeeded();
await page.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-page-counter/landing-copy-per-page.png', fullPage: false });
console.log('copy visible:', await howTo.isVisible());
console.log('copy text:', (await howTo.innerText()).slice(0, 300));

// Evidence 2: mixed-sizes result only shows aggregate + first page size
await page.goto('http://127.0.0.1:4361/app/pdf-page-counter/', { waitUntil: 'networkidle' });
await page.locator('input[type=file]').first().setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/mixed-sizes.pdf');
await page.waitForFunction(() => document.querySelector('[data-wb-meta]')?.textContent?.trim());
await page.waitForTimeout(1200);
console.log('mixed rows:', await page.locator('.wb-table').innerText());
await page.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-page-counter/mixed-sizes-result.png', fullPage: true });
await browser.close();
