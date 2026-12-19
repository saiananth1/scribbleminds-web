// Edge cases for Merge PDFs: page-cap boundary, over-limit, stale results,
// drop-zone input, recovery after removing an unreadable file.
// Run from the repo root: node .scratch/pdf-audit/merge-pdf/edge.mjs
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { BASE, SHOTS, fixture, watch, pdfInfo } from './lib.mjs';

const ROUTE = '/pdf-tools/merge-pdf/';
const VIEWPORT = { width: 1440, height: 1000 };
const checks = [];
function t(C, name, cond, detail = '') {
  checks.push({ C, name, pass: Boolean(cond), detail: String(detail) });
  console.log(`${cond ? 'ok  ' : 'FAIL'} [${C}] ${name}${cond || !detail ? '' : ` :: ${detail}`}`);
}
const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();

const browser = await chromium.launch();
async function open() {
  const context = await browser.newContext({ viewport: VIEWPORT, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  watch(page, errors);
  await page.goto(BASE + ROUTE, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
  return { page, context, errors };
}
async function upload(page, names, button = 'Choose PDFs') {
  const btn = page.getByRole('button', { name: button, exact: true }).first();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), btn.click()]);
  await chooser.setFiles(names.map(fixture));
}
async function waitCounts(page, n) {
  await page.waitForFunction((n) => {
    const rows = [...document.querySelectorAll('ol[data-list] > li:not(.pdf-add-card-item)')];
    return rows.length === n && rows.every((r) => /(?:\d+ pages?)$/.test(r.querySelector('[data-merge-caption]')?.textContent || ''));
  }, n, { timeout: 90000 });
}
async function mergeExpectError(page, expected) {
  await page.getByRole('button', { name: 'Merge PDFs', exact: true }).click();
  await page.waitForFunction((exp) => (document.querySelector('[data-error]')?.textContent || '').includes(exp), expected, { timeout: 120000 });
  return norm(await page.locator('[data-error]').textContent());
}

try {
  // E1: over the 100-page cap.
  {
    const C = 'over 100 pages';
    const { page, context, errors } = await open();
    try {
      await upload(page, ['sixty-pages.pdf', 'sixty-pages.pdf']);
      await waitCounts(page, 2);
      t(C, 'tally warns over the 100-page limit', /Over the 100-page limit/.test(await page.locator('[data-merge-warn]').textContent()), await page.locator('[data-merge-warn]').textContent());
      const err = await mergeExpectError(page, 'Use a PDF or selection with no more than 100 pages.');
      t(C, 'exact page-cap error at merge', err === 'Use a PDF or selection with no more than 100 pages.', err);
      t(C, 'no download after page-cap failure', await page.locator('[data-downloads] li').count() === 0);
      t(C, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
    } finally { await context.close(); }
  }

  // E2: exactly 100 pages is accepted.
  {
    const C = 'exactly 100 pages';
    const { page, context, errors } = await open();
    try {
      await upload(page, ['sixty-pages.pdf', 'twelve-pages.pdf', 'twelve-pages.pdf', 'twelve-pages.pdf', 'one-page.pdf', 'one-page.pdf', 'one-page.pdf', 'one-page.pdf']);
      await waitCounts(page, 8);
      t(C, 'status totals exactly 100 pages', /8 files · 100 of 100 pages/.test(norm(await page.locator('[data-status]').textContent())), norm(await page.locator('[data-status]').textContent()));
      await page.getByRole('button', { name: 'Merge PDFs', exact: true }).click();
      const link = page.locator('[data-downloads] a[download="merged.pdf"]');
      await link.waitFor({ state: 'visible', timeout: 120000 });
      const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
      const info = await pdfInfo(await readFile(await download.path()));
      t(C, 'merged output has 100 pages', info.pageCount === 100, String(info.pageCount));
      t(C, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
    } finally { await context.close(); }
  }

  // E3: changing the order after a merge clears the stale result.
  {
    const C = 'stale result';
    const { page, context, errors } = await open();
    try {
      await upload(page, ['simple-3p.pdf', 'one-page.pdf']);
      await waitCounts(page, 2);
      await page.getByRole('button', { name: 'Merge PDFs', exact: true }).click();
      await page.locator('[data-downloads] a[download="merged.pdf"]').waitFor({ state: 'visible', timeout: 120000 });
      await page.getByRole('button', { name: 'Move one-page.pdf up' }).click();
      t(C, 'download row cleared after reorder', await page.locator('[data-downloads] li').count() === 0);
      t(C, 'results section hidden after reorder', await page.locator('[data-results]').isHidden());
      t(C, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
    } finally { await context.close(); }
  }

  // E4: dropping files on the hero drop zone.
  {
    const C = 'drop zone';
    const { page, context, errors } = await open();
    try {
      const names = ['simple-3p.pdf', 'one-page.pdf'];
      const payload = [];
      for (const name of names) payload.push({ name, b64: (await readFile(fixture(name))).toString('base64') });
      await page.evaluate((files) => {
        const dt = new DataTransfer();
        for (const { name, b64 } of files) {
          const bin = atob(b64);
          const arr = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          dt.items.add(new File([arr], name, { type: 'application/pdf' }));
        }
        const drop = document.querySelector('[data-drop]');
        drop.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
        drop.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
      }, payload);
      await waitCounts(page, 2);
      t(C, 'dropping 2 PDFs queues both files', (await page.locator('ol[data-list] > li:not(.pdf-add-card-item)').count()) === 2);
      t(C, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
    } finally { await context.close(); }
  }

  // E5: removing an unreadable file recovers the totals line.
  {
    const C = 'recovery after unreadable';
    const { page, context, errors } = await open();
    try {
      await upload(page, ['simple-3p.pdf', 'corrupt.pdf']);
      await page.waitForFunction(() => [...document.querySelectorAll('[data-merge-caption]')].some((c) => (c.textContent || '').endsWith('? pages')));
      await page.getByRole('button', { name: 'Remove corrupt.pdf' }).click();
      await page.waitForFunction(() => /Choose at least two PDFs to merge\./.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 15000 });
      t(C, 'status recovers to the choose-two prompt', /^corrupt\.pdf removed\. Choose at least two PDFs to merge\.$/.test(norm(await page.locator('[data-status]').textContent())), norm(await page.locator('[data-status]').textContent()));
      t(C, 'tally replaces the unreadable warning with the one-more-file hint', /Add at least one more PDF/.test(await page.locator('[data-merge-warn]').textContent()) && !/could not be read here/.test(await page.locator('[data-merge-warn]').textContent()), await page.locator('[data-merge-warn]').textContent());
      t(C, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
    } finally { await context.close(); }
  }

  // E6: same file twice merges both copies.
  {
    const C = 'duplicate file';
    const { page, context, errors } = await open();
    try {
      await upload(page, ['one-page.pdf', 'one-page.pdf']);
      await waitCounts(page, 2);
      await page.getByRole('button', { name: 'Merge PDFs', exact: true }).click();
      const link = page.locator('[data-downloads] a[download="merged.pdf"]');
      await link.waitFor({ state: 'visible', timeout: 120000 });
      const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
      const info = await pdfInfo(await readFile(await download.path()));
      t(C, 'duplicate one-page.pdf merges to 2 pages', info.pageCount === 2, String(info.pageCount));
      t(C, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
    } finally { await context.close(); }
  }

  // E7: a single 13-file batch is rejected atomically.
  {
    const C = '13-file batch';
    const { page, context, errors } = await open();
    try {
      await upload(page, Array(13).fill('one-page.pdf'));
      await page.waitForFunction(() => /Choose up to 12 PDFs/.test(document.querySelector('[data-error]')?.textContent || ''), null, { timeout: 15000 });
      t(C, 'exact 12-file error for one 13-file batch', norm(await page.locator('[data-error]').textContent()) === 'Choose up to 12 PDFs and keep their combined size within 50 MB.', norm(await page.locator('[data-error]').textContent()));
      t(C, 'no files queued from the rejected batch', await page.locator('ol[data-list] > li:not(.pdf-add-card-item)').count() === 0);
      t(C, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
    } finally { await context.close(); }
  }

  // E8: encrypted file first in the list still reports the encrypted error.
  {
    const C = 'encrypted first';
    const { page, context, errors } = await open();
    try {
      await upload(page, ['protected.pdf', 'simple-3p.pdf']);
      await page.waitForFunction(() => [...document.querySelectorAll('[data-merge-caption]')].some((c) => (c.textContent || '').endsWith('? pages')));
      const err = await mergeExpectError(page, 'This PDF is encrypted.');
      t(C, 'encrypted error for first file', err === 'This PDF is encrypted. Choose an unlocked copy and try again.', err);
      t(C, 'no console/page/network errors', errors.length === 0, errors.join(' ;; '));
    } finally { await context.close(); }
  }
} finally {
  await browser.close();
}
const failed = checks.filter((c) => !c.pass);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed, ${failed.length} failed`);
process.exitCode = failed.length ? 1 : 0;
