import { chromium } from 'playwright';
import path from 'node:path';

const base = process.env.BASE || 'http://127.0.0.1:4361';
const corpus = path.resolve('.scratch/pdf-edge-corpus/files');
const browser = await chromium.launch();

// Evidence 1: protected.pdf producer
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${base}/app/pdf-inspector/`, { waitUntil: 'networkidle' });
await page.setInputFiles('#wb-pdf-inspector-file', path.join(corpus, 'protected.pdf'));
await page.waitForSelector('button.wb-run-btn:visible');
await page.locator('button.wb-run-btn').click();
await page.waitForFunction(() => document.querySelector('[data-wb-output]')?.innerText.includes('Pages'));
await page.waitForTimeout(400);
const rows = await page.locator('[data-wb-output]').innerText();
console.log('PROTECTED RESULT:\n' + rows);
await page.locator('.converter-panel').screenshot({ path: '.scratch/pdf-audit/pdf-inspector/protected-result-panel.png' });
await page.screenshot({ path: '.scratch/pdf-audit/pdf-inspector/protected-result-desktop.png', fullPage: true });

// Evidence 2: listing card description (timestamps promise)
await page.goto(`${base}/pdf-tools/`, { waitUntil: 'networkidle' });
const card = page.locator('article.tool-card[data-slug="pdf-inspector"]');
console.log('CARD TEXT:', (await card.innerText()).replace(/\n/g, ' | '));
await card.scrollIntoViewIfNeeded();
await card.screenshot({ path: '.scratch/pdf-audit/pdf-inspector/listing-card.png' });
await browser.close();
