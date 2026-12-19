import { webkit } from '/Users/sai/Documents/Scribbleminds/node_modules/playwright/index.mjs';

const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const logs = [];
page.on('console', (m) => { if (!['debug', 'log', 'info'].includes(m.type())) logs.push(`console.${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));

const layout = () => page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: innerWidth, bodyScroll: document.body.scrollWidth }));

await page.goto('http://127.0.0.1:4361/app/pdf-page-counter/', { waitUntil: 'networkidle' });
await page.locator('input[type=file]').first().setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/sixty-pages.pdf');
await page.waitForFunction(() => document.querySelector('[data-wb-meta]')?.textContent?.trim());
await page.waitForTimeout(1500);
console.log('before zoom', await layout());
await page.getByRole('button', { name: 'Zoom in' }).click();
await page.waitForTimeout(400);
await page.getByRole('button', { name: 'Zoom in' }).click();
await page.waitForTimeout(600);
console.log('after 2x zoom in', await layout());
const zoomText = await page.evaluate(() => [...document.querySelectorAll('.preview-zoom-button')].map(b => b.textContent.trim()).join(' '));
console.log('zoom row', zoomText);
// check preview scroller
console.log(await page.evaluate(() => {
  const el = document.querySelector('.preview-pages');
  if (!el) return 'no preview-pages';
  const s = getComputedStyle(el);
  return { overflowX: s.overflowX, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
}));
await page.screenshot({ path: '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-page-counter/mobile-zoom-150.png', fullPage: true });
console.log('logs', logs);
await browser.close();
