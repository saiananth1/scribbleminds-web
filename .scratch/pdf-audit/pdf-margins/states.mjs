import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import { readFile } from 'node:fs/promises';
const OUT = '.scratch/pdf-audit/pdf-margins/out';
const browser = await chromium.launch();

async function overflowState(page) {
  return page.evaluate(() => {
    const de = document.documentElement;
    const overflowing = [...document.querySelectorAll('body *')].filter((el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (s.position === 'fixed' || r.width === 0 || r.height === 0) return false;
      return r.right > window.innerWidth + 1 || r.left < -1;
    }).slice(0, 10).map((el) => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${String(el.className || '').split(' ').filter(Boolean).slice(0, 2).join('.')} right=${Math.round(el.getBoundingClientRect().right)}`);
    return { innerWidth: window.innerWidth, scrollWidth: de.scrollWidth, overflowing };
  });
}

for (const route of ['/pdf-tools/pdf-margins/', '/app/pdf-margins/']) {
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    const ctx = await browser.newContext({ viewport, acceptDownloads: true });
    const page = await ctx.newPage();
    const logs = [];
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`console.${m.type()}: ${m.text()}`); });
    page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
    await page.goto(`http://127.0.0.1:4361${route}`, { waitUntil: 'domcontentloaded' });
    await page.locator('input[type=file]').first().waitFor();
    const initial = await overflowState(page);
    await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/simple-3p.pdf');
    await page.waitForTimeout(600);
    const loaded = await overflowState(page);
    await page.locator('input[name=margin]').fill('10');
    await page.locator('[data-wb-run]:visible').first().click();
    await page.waitForFunction(() => !!document.querySelector('a[download]') || (document.querySelector('[data-wb-error]') && !document.querySelector('[data-wb-error]').hidden), { timeout: 120000 });
    const done = await overflowState(page);
    const meta = await page.locator('[data-wb-meta]').first().innerText().catch(() => '');
    const error = await page.locator('[data-wb-error]:visible').innerText().catch(() => '');
    let verified = null;
    if (await page.locator('a[download]').count()) {
      const [d] = await Promise.all([page.waitForEvent('download'), page.locator('a[download]').first().click()]);
      const bytes = await readFile(await d.path());
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const b = doc.getPage(0).getMediaBox();
      verified = { pages: doc.getPageCount(), firstBox: [Math.round(b.width), Math.round(b.height)] };
    }
    const tag = `${route.includes('/app/') ? 'app' : 'landing'}-${viewport.width}`;
    await page.screenshot({ path: `${OUT}/state-${tag}.png`, fullPage: false });
    console.log(JSON.stringify({ route, viewport: `${viewport.width}x${viewport.height}`, meta: meta.trim(), error: error.trim(), verified, initial, loaded, done, logs }));
    await ctx.close();
  }
}
await browser.close();
