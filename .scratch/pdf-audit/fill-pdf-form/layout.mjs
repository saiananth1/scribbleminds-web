import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const base = 'http://127.0.0.1:4361';
const root = '/Users/sai/Documents/Scribbleminds';
const scratch = path.join(root, '.scratch/pdf-audit/fill-pdf-form');
const fixtures = path.join(scratch, 'fixtures');
const corpus = path.join(root, '.scratch/pdf-edge-corpus/files');
fs.mkdirSync(path.join(scratch, 'shots'), { recursive: true });

const browser = await chromium.launch();
const results = [];

async function measure(page, label) {
  const data = await page.evaluate(() => {
    const doc = document.documentElement;
    const overflow = doc.scrollWidth - doc.clientWidth;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const style = getComputedStyle(el);
      if (style.position === 'fixed' || style.visibility === 'hidden' || style.display === 'none') continue;
      if (r.right > window.innerWidth + 1 || r.left < -1) {
        offenders.push({ tag: el.tagName, cls: String(el.className).slice(0, 60), left: Math.round(r.left), right: Math.round(r.right) });
      }
    }
    return { viewport: window.innerWidth, scrollWidth: doc.scrollWidth, overflow, offenders: offenders.slice(0, 15), offenderCount: offenders.length };
  });
  results.push({ label, ...data });
  console.log(label, JSON.stringify({ viewport: data.viewport, scrollWidth: data.scrollWidth, overflow: data.overflow, offenderCount: data.offenderCount, offenders: data.offenders.slice(0, 5) }));
  await page.screenshot({ path: path.join(scratch, 'shots', `${label}.png`), fullPage: true });
}

for (const vp of [{ name: 'desktop', width: 1440, height: 1000 }, { name: 'mobile', width: 390, height: 844 }]) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, acceptDownloads: true });
  const page = await context.newPage();
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
  page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));

  await page.goto(base + '/pdf-tools/fill-pdf-form/', { waitUntil: 'networkidle' });
  await measure(page, `${vp.name}-landing-empty`);
  await page.setInputFiles('[data-picker]', path.join(fixtures, 'multi-field.pdf'));
  await page.waitForSelector('[data-workspace]:not([hidden])');
  await page.waitForTimeout(1200); // let preview render
  await measure(page, `${vp.name}-landing-loaded`);

  // controls reachable / tappable size on mobile
  const saveBox = await page.locator('[data-save]').boundingBox();
  const minControl = await page.evaluate(() => Math.min(...[...document.querySelectorAll('[data-fields] input, [data-fields] select, [data-fields] textarea')].map((el) => el.getBoundingClientRect().height)));
  console.log(vp.name, 'save button height', saveBox?.height, 'min field control height', minControl);

  await page.goto(base + '/app/fill-pdf-form/', { waitUntil: 'networkidle' });
  await measure(page, `${vp.name}-app-empty`);
  await page.setInputFiles('[data-picker]', path.join(fixtures, 'multi-field.pdf'));
  await page.waitForSelector('[data-workspace]:not([hidden])');
  await page.waitForTimeout(1200);
  await measure(page, `${vp.name}-app-loaded`);
  console.log(vp.name, 'logs:', logs.length ? logs : 'none');
  await context.close();
}

fs.writeFileSync(path.join(scratch, 'layout-report.json'), JSON.stringify(results, null, 2));
await browser.close();
