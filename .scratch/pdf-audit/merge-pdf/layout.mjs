// Layout audit for Merge PDFs on both routes at desktop 1440x1000 and mobile 390x844.
// Run from the repo root: node .scratch/pdf-audit/merge-pdf/layout.mjs
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { BASE, SHOTS, fixture, watch, pdfInfo } from './lib.mjs';

const checks = [];
function t(caseName, name, cond, detail = '') {
  checks.push({ case: caseName, name, pass: Boolean(cond), detail: String(detail) });
  const mark = cond ? 'ok  ' : 'FAIL';
  console.log(`${mark} [${caseName}] ${name}${cond || !detail ? '' : ` :: ${detail}`}`);
}
const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();

function overflowReport() {
  const vw = window.innerWidth;
  const clipped = (el) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/(auto|scroll|hidden|clip)/.test(s.overflowX)) return true;
    }
    return false;
  };
  const outliers = [...document.querySelectorAll('body *')].filter((el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none') return false;
    if (r.right > vw + 1 || r.left < -1) return !clipped(el);
    return false;
  }).slice(0, 15).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} [${Math.round(el.getBoundingClientRect().left)},${Math.round(el.getBoundingClientRect().right)}]`);
  const list = document.querySelector('ol[data-list]');
  return {
    docScrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    innerWidth: vw,
    listScrollWidth: list?.scrollWidth ?? 0,
    listClientWidth: list?.clientWidth ?? 0,
    outliers,
  };
}

async function open(browser, route, viewport) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  watch(page, errors);
  await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-pdf-workspace="merge"]').waitFor();
  await page.waitForFunction(() => {
    const b = document.querySelector('[data-choose]');
    return b && !b.disabled;
  });
  return { page, context, errors };
}

async function upload(page, names, button = 'Choose PDFs') {
  const files = names.map((n) => fixture(n));
  const btn = page.getByRole('button', { name: button, exact: true }).first();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), btn.click()]);
  await chooser.setFiles(files);
}

async function waitCounts(page, count) {
  await page.waitForFunction((count) => {
    const rows = [...document.querySelectorAll('ol[data-list] > li:not(.pdf-add-card-item)')];
    if (rows.length !== count) return false;
    return rows.every((r) => /(?:\d+ pages?)$/.test(r.querySelector('[data-merge-caption]')?.textContent || ''));
  }, count, { timeout: 60000 });
}

const browser = await chromium.launch();
try {
  for (const route of ['/pdf-tools/merge-pdf/', '/app/merge-pdf/']) {
    for (const vp of [{ width: 1440, height: 1000, label: 'desktop' }, { width: 390, height: 844, label: 'mobile' }]) {
      const C = `${route} ${vp.label} ${vp.width}px`;
      const { page, context, errors } = await open(browser, route, { width: vp.width, height: vp.height });
      try {
        const empty = await page.evaluate(overflowReport);
        t(C, 'no horizontal overflow on empty page', empty.docScrollWidth <= empty.innerWidth, JSON.stringify(empty));
        await page.screenshot({ path: path.join(SHOTS, `layout-${route.includes('/app/') ? 'app' : 'landing'}-${vp.width}-empty.png`), fullPage: true });

        await upload(page, ['simple-3p.pdf', 'mixed-sizes.pdf', 'twelve-pages.pdf']);
        await waitCounts(page, 3);
        const withFiles = await page.evaluate(overflowReport);
        t(C, 'no horizontal overflow with 3 files', withFiles.docScrollWidth <= withFiles.innerWidth, JSON.stringify(withFiles));
        t(C, 'file list itself does not scroll horizontally', withFiles.listScrollWidth <= withFiles.listClientWidth + 1, `${withFiles.listScrollWidth} > ${withFiles.listClientWidth}`);
        t(C, 'tally panel visible with files', await page.locator('[data-merge-tally]').isVisible());
        t(C, 'Merge PDFs button visible', await page.getByRole('button', { name: 'Merge PDFs', exact: true }).isVisible());
        t(C, 'Move up/down and Remove controls present', await page.locator('[data-move-up]').count() === 3 && await page.locator('[data-move-down]').count() === 3 && await page.locator('[data-remove-file]').count() === 3);
        await page.screenshot({ path: path.join(SHOTS, `layout-${route.includes('/app/') ? 'app' : 'landing'}-${vp.width}-files.png`), fullPage: true });

        await page.getByRole('button', { name: 'Merge PDFs', exact: true }).click();
        const link = page.locator('[data-downloads] a[download="merged.pdf"]');
        await link.waitFor({ state: 'visible', timeout: 120000 });
        const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
        const bytes = await readFile(await download.path());
        t(C, 'merged download re-opens with 20 pages', (await pdfInfo(bytes)).pageCount === 20, String((await pdfInfo(bytes)).pageCount));
        const withResult = await page.evaluate(overflowReport);
        t(C, 'no horizontal overflow with result', withResult.docScrollWidth <= withResult.innerWidth, JSON.stringify(withResult));
        t(C, 'Download PDF link visible', await link.isVisible());
        await page.screenshot({ path: path.join(SHOTS, `layout-${route.includes('/app/') ? 'app' : 'landing'}-${vp.width}-result.png`), fullPage: true });

        if (route.includes('/app/')) {
          const reset = page.locator('[data-app-reset]');
          if (await reset.isVisible()) {
            await reset.click();
            t(C, 'Reset tool clears files and results', (await page.locator('ol[data-list] > li:not(.pdf-add-card-item)').count()) === 0 && await page.locator('[data-results]').isHidden());
          } else {
            t(C, 'Reset tool visible in app header', false, 'reset button not visible');
          }
        }
        t(C, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
      } finally { await context.close(); }
    }
  }
} finally { await browser.close(); }
const failed = checks.filter((c) => !c.pass);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed, ${failed.length} failed`);
process.exitCode = failed.length ? 1 : 0;
