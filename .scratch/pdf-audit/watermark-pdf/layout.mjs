// Layout audit for watermark-pdf at desktop 1440x1000 and mobile 390x844 (plus
// a 320 px reflow check), both routes, in empty / file+text / result states:
// horizontal overflow, elements beyond the viewport, clipped text, overlapping
// key controls, missing run/download controls, and watermark overlay bounds.
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/watermark-pdf';
const SHOTS = path.join(OUT, 'shots');
await mkdir(SHOTS, { recursive: true });

const ROUTES = { app: '/app/watermark-pdf/', landing: '/pdf-tools/watermark-pdf/' };
const VIEWPORTS = {
  '1440x1000': { width: 1440, height: 1000 },
  '390x844': { width: 390, height: 844 },
  '320x700': { width: 320, height: 700 },
};

const issues = [];
const logsAll = [];
function issue(kind, route, viewport, detail) {
  issues.push({ kind, route, viewport, ...detail });
  console.log(`ISSUE [${kind}] ${route} ${viewport}: ${JSON.stringify(detail).slice(0, 400)}`);
}

const browser = await chromium.launch();

async function measure(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const visible = (el) => {
      const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
      return r.width > 0.5 && r.height > 0.5 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
    };
    const scrollableX = (el) => {
      for (let n = el; n && n !== document.body; n = n.parentElement) {
        const o = getComputedStyle(n).overflowX;
        if (o === 'auto' || o === 'scroll' || o === 'hidden') return true;
      }
      return false;
    };
    const overflowing = [...document.querySelectorAll('body *')].filter((el) => {
      if (!visible(el) || scrollableX(el)) return false;
      const r = el.getBoundingClientRect();
      if (r.right > vw + 1 || r.left < -1) return !el.closest('[aria-hidden="true"]');
      return false;
    }).slice(0, 12).map((el) => ({
      tag: el.tagName.toLowerCase(), cls: (el.className?.baseVal ?? el.className ?? '').toString().slice(0, 60),
      text: (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 50),
      rect: [Math.round(el.getBoundingClientRect().left), Math.round(el.getBoundingClientRect().right), Math.round(el.getBoundingClientRect().width)],
    }));
    const clipped = [...document.querySelectorAll('body *')].filter((el) => {
      if (!visible(el) || !(el.textContent ?? '').trim()) return false;
      if (el.closest('.visually-hidden, .sr-only, .sr-heading, [hidden]')) return false;
      const s = getComputedStyle(el);
      return (s.overflow === 'hidden' || s.overflowX === 'hidden') && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0;
    }).slice(0, 12).map((el) => ({
      tag: el.tagName.toLowerCase(), cls: (el.className?.baseVal ?? el.className ?? '').toString().slice(0, 50),
      text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 50), client: el.clientWidth, scroll: el.scrollWidth,
    }));
    const containerSel = '[data-option], [data-run], [data-status], [data-error-summary], [data-results], [data-choose], [data-generic-workspace], [data-files], [data-generic-preview]';
    const boxes = [...document.querySelectorAll(containerSel)].filter(visible).map((el) => ({
      el, r: el.getBoundingClientRect(),
      label: `${el.tagName.toLowerCase()}.${(el.className?.baseVal ?? el.className ?? '').toString().split(/\s+/)[0]}`,
    }));
    const overlaps = [];
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const A = boxes[i], B = boxes[j];
        if (A.el.contains(B.el) || B.el.contains(A.el)) continue;
        const w = Math.min(A.r.right, B.r.right) - Math.max(A.r.left, B.r.left);
        const h = Math.min(A.r.bottom, B.r.bottom) - Math.max(A.r.top, B.r.top);
        if (w > 2 && h > 2) overlaps.push({ a: A.label, b: B.label, area: Math.round(w * h) });
      }
    }
    const buttons = [...document.querySelectorAll('button, a[href], input, select')].filter(visible).map((el) => ({
      label: (el.getAttribute('aria-label') || el.textContent || el.name || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 40),
      inView: el.getBoundingClientRect().top >= 0 && el.getBoundingClientRect().bottom <= window.innerHeight,
      disabled: el.disabled === true,
      size: [Math.round(el.getBoundingClientRect().width), Math.round(el.getBoundingClientRect().height)],
    }));
    // Watermark overlay must stay inside its page sheet.
    const overlays = [...document.querySelectorAll('[data-watermark-preview]')].map((svg) => {
      const paper = svg.closest('.preview-paper');
      const label = svg.querySelector('text, g');
      const pr = paper.getBoundingClientRect();
      const lr = label?.getBoundingClientRect();
      return lr ? {
        page: paper.dataset.pageNumber,
        inside: lr.left >= pr.left - 1 && lr.right <= pr.right + 1 && lr.top >= pr.top - 1 && lr.bottom <= pr.bottom + 1,
        label: [Math.round(lr.left), Math.round(lr.top), Math.round(lr.width), Math.round(lr.height)],
        paper: [Math.round(pr.left), Math.round(pr.top), Math.round(pr.width), Math.round(pr.height)],
      } : null;
    });
    return {
      vw, docScrollWidth: document.documentElement.scrollWidth, bodyScrollWidth: document.body.scrollWidth,
      overflowing, clipped, overlaps, buttons, overlays,
    };
  });
}

for (const [route, url] of Object.entries(ROUTES)) {
  for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
    const page = await browser.newPage({ viewport, acceptDownloads: true });
    const logs = [];
    page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
    page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
    try {
      await page.goto(BASE + url, { waitUntil: 'networkidle' });
      let m = await measure(page);
      if (m.docScrollWidth > m.vw + 1) issue('horizontal-overflow', route, vpName, { state: 'empty', docScrollWidth: m.docScrollWidth, vw: m.vw });
      if (m.overflowing.length) issue('elements-beyond-viewport', route, vpName, { state: 'empty', elements: m.overflowing });
      if (m.clipped.length) issue('clipped-text', route, vpName, { state: 'empty', elements: m.clipped });
      if (m.overlaps.length) issue('overlap', route, vpName, { state: 'empty', overlaps: m.overlaps });
      await page.screenshot({ path: path.join(SHOTS, `layout-${route}-${vpName}-empty.png`), fullPage: true });

      await page.locator('input[type=file]').setInputFiles(`${CORPUS}/simple-3p.pdf`);
      await page.waitForFunction(() => document.querySelector('[data-generic-preview] .preview-paper'), null, { timeout: 25000 }).catch(() => {});
      await page.locator('input[name=text]').fill('CONFIDENTIAL DRAFT');
      await page.locator('input[name=opacity]').fill('60');
      await page.waitForTimeout(500);
      m = await measure(page);
      if (m.docScrollWidth > m.vw + 1) issue('horizontal-overflow', route, vpName, { state: 'file-loaded', docScrollWidth: m.docScrollWidth, vw: m.vw });
      if (m.overflowing.length) issue('elements-beyond-viewport', route, vpName, { state: 'file-loaded', elements: m.overflowing });
      if (m.clipped.length) issue('clipped-text', route, vpName, { state: 'file-loaded', elements: m.clipped });
      if (m.overlaps.length) issue('overlap', route, vpName, { state: 'file-loaded', overlaps: m.overlaps });
      const clippedOverlay = m.overlays.filter((o) => o && !o.inside);
      if (clippedOverlay.length) issue('overlay-outside-page', route, vpName, { state: 'file-loaded', overlays: clippedOverlay });
      if (!m.buttons.find((b) => b.label === 'Add watermark')) issue('missing-run-button', route, vpName, { state: 'file-loaded' });
      const runButton = m.buttons.find((b) => b.label === 'Add watermark');
      if (runButton && (runButton.size[0] < 44 || runButton.size[1] < 44)) issue('small-run-target', route, vpName, { state: 'file-loaded', size: runButton.size });
      await page.screenshot({ path: path.join(SHOTS, `layout-${route}-${vpName}-file.png`), fullPage: true });

      await page.locator('[data-run]').click();
      await page.waitForFunction(() => !document.querySelector('[data-results]')?.hidden || document.querySelector('[data-error]')?.textContent?.trim(), null, { timeout: 90000 });
      await page.waitForTimeout(500);
      m = await measure(page);
      if (m.docScrollWidth > m.vw + 1) issue('horizontal-overflow', route, vpName, { state: 'result', docScrollWidth: m.docScrollWidth, vw: m.vw });
      if (m.overflowing.length) issue('elements-beyond-viewport', route, vpName, { state: 'result', elements: m.overflowing });
      if (m.clipped.length) issue('clipped-text', route, vpName, { state: 'result', elements: m.clipped });
      if (m.overlaps.length) issue('overlap', route, vpName, { state: 'result', overlaps: m.overlaps });
      const hasDownload = await page.locator('[data-result-list] a[download]').count();
      if (!hasDownload) issue('no-download-link', route, vpName, { state: 'result' });
      await page.screenshot({ path: path.join(SHOTS, `layout-${route}-${vpName}-result.png`), fullPage: true });
    } finally {
      if (logs.length) { issue('console', route, vpName, { logs }); logsAll.push(...logs); }
      await page.close();
    }
  }
}
await browser.close();
console.log(`\nLAYOUT ISSUES: ${issues.length}`);
