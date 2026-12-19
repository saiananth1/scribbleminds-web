import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(base + '/app/pdf-to-html/', { waitUntil: 'networkidle' });
await page.locator('input[type="file"]').setInputFiles(corpus + '/simple-3p.pdf');
await page.getByRole('button', { name: /Convert to HTML/i }).first().waitFor({ state: 'visible', timeout: 15000 });
await page.getByRole('button', { name: /Convert to HTML/i }).first().click();
await page.locator('[data-wb-output] pre').waitFor({ state: 'visible', timeout: 20000 });
await page.waitForTimeout(800);
const btns = await page.evaluate(() => [...document.querySelectorAll('button')].map((b) => {
  const cs = getComputedStyle(b);
  const r = b.getBoundingClientRect();
  return { text: (b.innerText || b.getAttribute('aria-label') || '').trim().slice(0, 40), visible: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0, disabled: b.disabled, cls: b.className.slice(0, 60) };
}).filter((b) => b.text));
console.log(JSON.stringify(btns, null, 1));
console.log('download anchors:', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('a[download]')].map((a) => ({ text: a.innerText.trim(), name: a.getAttribute('download'), visible: a.getBoundingClientRect().width > 0 })))));
await browser.close();
