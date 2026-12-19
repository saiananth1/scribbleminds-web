import { chromium } from 'playwright';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('console', (m) => console.log('CONSOLE', m.type(), m.text().slice(0, 200)));
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
await page.locator('input[type=file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/simple-3p.pdf');
for (let i = 0; i < 12; i++) {
  await page.waitForTimeout(500);
  const state = await page.evaluate(() => ({
    zooms: [...document.querySelectorAll('[data-zoom]')].map((e) => ({ text: e.textContent, visible: e.offsetParent !== null })),
    toolbar: [...document.querySelectorAll('.preview-toolbar')].map((e) => ({ visible: e.offsetParent !== null, text: e.textContent.trim().slice(0, 80) })),
    meta: document.querySelector('[data-preview-meta]')?.textContent,
  }));
  console.log(i, JSON.stringify(state));
  if (state.zooms.some((z) => z.visible)) break;
}
await browser.close();
