import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.goto(`${BASE}/app/pdf-n-up/`, { waitUntil: 'networkidle' });
const form = page.locator('form[data-wb-slug="pdf-n-up"]');
const target = process.argv[2];
const label = process.argv[3] || 'preview';
await form.locator('input[type=file]').setInputFiles(target);
await page.waitForTimeout(2500);
await page.screenshot({ path: `.scratch/pdf-audit/pdf-n-up/${label}.png`, fullPage: false });
console.log('saved', label);
await browser.close();
