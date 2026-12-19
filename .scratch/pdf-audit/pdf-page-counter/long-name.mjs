import { webkit } from '/Users/sai/Documents/Scribbleminds/node_modules/playwright/index.mjs';

const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const logs = [];
page.on('console', (m) => { if (!['debug', 'log', 'info'].includes(m.type())) logs.push(`console.${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));

const layout = () => page.evaluate(() => {
  const vw = innerWidth;
  const offenders = [];
  for (const el of document.querySelectorAll('body *')) {
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width && r.height && (r.right > vw + 1 || r.left < -1)) {
      let p = el.parentElement; let inScroller = false;
      while (p) { const ps = getComputedStyle(p); if (/(auto|scroll)/.test(ps.overflowX) && p.scrollWidth > p.clientWidth) { inScroller = true; break; } p = p.parentElement; }
      if (!inScroller) offenders.push({ tag: el.tagName, cls: String(el.className).slice(0, 90), right: Math.round(r.right), left: Math.round(r.left) });
    }
  }
  return { scrollWidth: document.documentElement.scrollWidth, innerWidth: vw, offenders: offenders.slice(0, 10) };
});

for (const [name, fixture] of [
  ['long-valid', '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-page-counter/a-very-long-document-name-that-keeps-going-and-going-quarterly-financial-report-with-appendix-and-supporting-tables-2026-final-v3.pdf'],
  ['long-corrupt', '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-page-counter/a-very-long-corrupt-document-name-that-keeps-going-and-going-quarterly-financial-report-broken-download-2026.pdf'],
]) {
  await page.goto('http://127.0.0.1:4361/app/pdf-page-counter/', { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles(fixture);
  await page.waitForFunction(() => document.querySelector('[data-wb-meta]')?.textContent?.trim() || document.querySelector('[data-wb-error]')?.textContent?.trim());
  await page.waitForTimeout(1200);
  const info = await page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const err = q('[data-wb-error]');
    const meta = q('[data-wb-meta]');
    const label = q('[data-wb-file-label]');
    const lr = label?.getBoundingClientRect();
    return {
      meta: meta && !meta.hidden ? meta.textContent.trim() : '',
      error: err && !err.hidden ? err.textContent.trim().slice(0, 160) : '',
      labelText: label?.textContent.trim().slice(0, 120),
      labelRect: lr ? { right: Math.round(lr.right), width: Math.round(lr.width) } : null,
      errorRect: err && !err.hidden ? (() => { const r = err.getBoundingClientRect(); return { right: Math.round(r.right), width: Math.round(r.width) }; })() : null,
    };
  });
  console.log(name, JSON.stringify(info));
  console.log(name, 'layout', JSON.stringify(await layout()));
  await page.screenshot({ path: `/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-page-counter/mobile-${name}.png`, fullPage: true });
}
console.log('logs:', logs);
await browser.close();
