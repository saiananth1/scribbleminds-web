import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto('http://127.0.0.1:4361/pdf-tools/');
const card = page.locator('article.tool-card[data-slug="pdf-version"]').first();
await card.scrollIntoViewIfNeeded();
console.log(await card.innerText());
await card.screenshot({ path: '.scratch/pdf-audit/pdf-version/shots/pdf-version-card.png' });
await browser.close();
