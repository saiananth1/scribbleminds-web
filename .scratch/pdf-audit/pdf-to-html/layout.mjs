import { chromium } from 'playwright';
import path from 'node:path';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const outDir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-to-html';
const browser = await chromium.launch();
const problems = [];

async function overflowInfo(page) {
  return page.evaluate(() => {
    const iw = window.innerWidth;
    const doc = document.documentElement;
    const wide = [];
    for (const el of document.querySelectorAll('main *')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.right > iw + 1 || r.left < -1) {
        // skip elements inside a scrollable ancestor (their overflow is contained)
        let p = el.parentElement, scrollable = false;
        while (p && p !== document.body) {
          const pcs = getComputedStyle(p);
          if (/(auto|scroll|hidden)/.test(pcs.overflowX)) { scrollable = true; break; }
          p = p.parentElement;
        }
        if (scrollable) continue;
        wide.push({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 60), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), text: (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40) });
      }
    }
    return { iw, scrollWidth: doc.scrollWidth, bodyScrollWidth: document.body.scrollWidth, horizontallyScrollable: doc.scrollWidth > iw + 1, wide: wide.slice(0, 12) };
  });
}

async function check(page, label) {
  const info = await overflowInfo(page);
  const bad = info.horizontallyScrollable || info.wide.length > 0;
  console.log(`${bad ? 'FAIL' : 'ok  '} ${label}: scrollWidth=${info.scrollWidth} iw=${info.iw} wide=${JSON.stringify(info.wide)}`);
  if (bad) problems.push({ label, ...info });
  await page.screenshot({ path: path.join(outDir, `layout-${label.replace(/[^a-z0-9]+/gi, '-')}.png`) });
  return info;
}

for (const vp of [{ width: 1440, height: 1000, tag: 'desktop' }, { width: 390, height: 844, tag: 'mobile' }]) {
  for (const route of ['/app/pdf-to-html/', '/pdf-tools/pdf-to-html/']) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    const logs = [];
    page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
    page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
    page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText ?? '')));
    const rtag = route.includes('/app/') ? 'app' : 'landing';
    await page.goto(base + route, { waitUntil: 'networkidle' });
    await check(page, `${vp.tag}-${rtag}-initial`);
    await page.locator('input[type="file"]').setInputFiles(corpus + '/tables.pdf');
    await page.locator('.preview-page').first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(800);
    await check(page, `${vp.tag}-${rtag}-preview-tables`);
    await page.getByRole('button', { name: /Convert to HTML/i }).first().click();
    await page.locator('[data-wb-output] pre').waitFor({ state: 'visible', timeout: 30000 });
    await page.waitForTimeout(500);
    const pre = await page.evaluate(() => {
      const p = document.querySelector('[data-wb-output] pre');
      if (!p) return null;
      const cs = getComputedStyle(p);
      return { clientWidth: p.clientWidth, scrollWidth: p.scrollWidth, overflowX: cs.overflowX, whiteSpace: cs.whiteSpace };
    });
    console.log(`     pre after tables result: ${JSON.stringify(pre)}`);
    await check(page, `${vp.tag}-${rtag}-result-tables`);
    console.log('     logs:', logs.length ? logs.join(' || ') : '(none)');
    await page.close();
  }
}
console.log('\nPROBLEMS:', problems.length ? JSON.stringify(problems, null, 2) : '(none)');
await browser.close();
