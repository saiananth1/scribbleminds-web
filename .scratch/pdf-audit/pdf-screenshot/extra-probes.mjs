import { chromium } from 'playwright';

const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const outDir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-screenshot';

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));

// bad-file previews on the app route
await page.goto(base + '/app/pdf-screenshot/', { waitUntil: 'networkidle' });
for (const f of ['protected.pdf', 'corrupt.pdf', 'zero-byte.pdf']) {
  await page.setInputFiles('#wb-pdf-screenshot-file', `${corpus}/${f}`);
  await page.waitForTimeout(2500);
  const previewText = (await page.textContent('[data-wb-preview]'))?.replace(/\s+/g, ' ').trim().slice(0, 200);
  const previewHtml = (await page.innerHTML('[data-wb-preview]')).slice(0, 300);
  console.log(`${f}: previewText="${previewText}"`);
  await page.screenshot({ path: `${outDir}/preview-${f.replace('.pdf', '')}.png`, fullPage: false });
}
console.log('logs:', logs);

// landing route mobile: upload + run + overflow
await page.goto(base + '/pdf-tools/pdf-screenshot/', { waitUntil: 'networkidle' });
await page.setInputFiles('#wb-pdf-screenshot-file', `${corpus}/mixed-sizes.pdf`);
await page.fill('#wb-pdf-screenshot-page', '4');
await page.fill('#wb-pdf-screenshot-x', '25');
await page.fill('#wb-pdf-screenshot-width', '50');
await page.click('[data-wb-run]');
await page.waitForFunction(() => {
  const meta = document.querySelector('[data-wb-meta]');
  const err = document.querySelector('[data-wb-error]');
  return (meta && !meta.hidden) || (err && !err.hidden);
}, { timeout: 90000 });
console.log('landing mobile result meta:', await page.textContent('[data-wb-meta]'));
const metrics = await page.evaluate(() => ({
  vw: innerWidth,
  docW: document.documentElement.scrollWidth,
  overflow: document.documentElement.scrollWidth > innerWidth + 1,
}));
console.log('landing mobile overflow:', metrics);
await page.screenshot({ path: `${outDir}/layout-landing-mobile-result.png`, fullPage: true });
console.log('logs2:', logs);
await browser.close();
