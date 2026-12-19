import fs from 'node:fs';
import path from 'node:path';
import { BASE, OUT, launch, newPage, saveJson } from './helpers.mjs';

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 1000 },
  { name: 'mobile', width: 390, height: 844 },
];

const STATES = [
  { name: 'landing', url: '/pdf-tools/pdf-to-webp/' },
  { name: 'app-empty', url: '/app/pdf-to-webp/' },
  { name: 'app-file', url: '/app/pdf-to-webp/', file: '.scratch/pdf-edge-corpus/files/one-page.pdf' },
  { name: 'app-result', url: '/app/pdf-to-webp/', file: '.scratch/pdf-edge-corpus/files/one-page.pdf', run: true },
];

const measure = () => {
  const vw = document.documentElement.clientWidth;
  const docOverflow = document.documentElement.scrollWidth - vw;
  const bodyOverflow = document.body.scrollWidth - vw;
  const offenders = [];
  const isClipped = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const ox = getComputedStyle(p).overflowX;
      if (ox === 'auto' || ox === 'scroll' || ox === 'hidden' || ox === 'clip') return true;
    }
    return false;
  };
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if ((r.right > vw + 1 || r.left < -1) && !isClipped(el)) {
      offenders.push({
        tag: el.tagName.toLowerCase(),
        cls: (el.className && typeof el.className === 'string' ? el.className : '').slice(0, 80),
        left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width),
      });
    }
  }
  offenders.sort((a, b) => b.right - a.right);
  return { vw, docOverflow, bodyOverflow, offenders: offenders.slice(0, 12), offenderCount: offenders.length };
};

const browser = await launch();
const report = [];

for (const vp of VIEWPORTS) {
  for (const st of STATES) {
    const { context, page, logs } = await newPage(browser, { width: vp.width, height: vp.height });
    await page.goto(BASE + st.url, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);
    if (st.file) {
      await page.waitForSelector('input[type=file][data-wb-file]', { state: 'attached' });
      await page.setInputFiles('input[type=file][data-wb-file]', st.file);
      await page.waitForTimeout(1200);
    }
    if (st.run) {
      await page.waitForFunction(() => {
        const run = document.querySelector('[data-wb-run]');
        return run && !run.disabled;
      }, null, { timeout: 60000 });
      await page.click('[data-wb-run]');
      await page.waitForFunction(() => {
        const meta = document.querySelector('[data-wb-meta]');
        return meta && !meta.hidden && meta.textContent.trim();
      }, null, { timeout: 120000 });
      await page.waitForTimeout(400);
    }
    const data = await page.evaluate(measure);
    const shot = path.join(OUT, `layout-${st.name}-${vp.name}.png`);
    await page.screenshot({ path: shot, fullPage: false });
    const entry = {
      state: st.name, viewport: vp.name, url: st.url,
      ...data, screenshot: path.relative(process.cwd(), shot),
      consoleErrors: logs.consoleErrors, pageErrors: logs.pageErrors, failedRequests: logs.failedRequests,
    };
    const bad = data.docOverflow > 1 || data.bodyOverflow > 1 || logs.pageErrors.length || logs.consoleErrors.length;
    console.log(`${bad ? 'FAIL' : 'ok  '} ${st.name} @ ${vp.name}: docOverflow=${data.docOverflow} bodyOverflow=${data.bodyOverflow} offenders=${data.offenderCount} console=${logs.consoleErrors.length} pageerrors=${logs.pageErrors.length}`);
    if (data.offenders.length) console.log('     offenders:', JSON.stringify(data.offenders.slice(0, 5)));
    report.push(entry);
    await context.close();
  }
}

await browser.close();
saveJson('layout-report.json', report);
