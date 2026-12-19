import { chromium } from '@playwright/test';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto('http://127.0.0.1:4361/pdf-tools/scan-to-pdf/');
await page.locator('input[data-picker]').setInputFiles(['tests/fixtures/image-tools/rgb.jpg']);
await page.waitForTimeout(300);
console.log(await page.locator('[data-clear]').evaluate(el => {
  const chain=[]; let n=el;
  while(n){ const cs=getComputedStyle(n); chain.push({tag:n.tagName, cls:n.className, hidden:n.hidden??null, display:cs.display, vis:cs.visibility, rect:n.getBoundingClientRect().toJSON()}); n=n.parentElement; }
  return chain;
}));
console.log('hero-controls rect', await page.locator('.hero-controls').evaluate(el=>el.getBoundingClientRect().toJSON()));
console.log('drop rect', await page.locator('[data-drop]').evaluate(el=>el.getBoundingClientRect().toJSON()));
await browser.close();
