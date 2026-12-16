import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export default async function run(t) {
  const page = t.page;
  // CUSTOM redaction box (distinct from repo tests 10/15/50/12):
  // sample.pdf text sits at x=56/595 (~9%), y=760/842 from bottom (~8-10% from top), 24pt.
  const COORDS = { left: '5', top: '8', width: '80', height: '6' };

  async function poll(fn, timeoutMs = 30000, step = 500) {
    const start = Date.now();
    let last = null;
    while (Date.now() - start < timeoutMs) {
      try { last = await fn(); if (last) return last; } catch {}
      await page.waitForTimeout(step);
    }
    return last;
  }

  // 1) Page loads with right heading/controls
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(/Redact PDF/i.test(h), `heading is Redact PDF: ${h.trim()}`);
  const choose = page.getByRole('button', { name: 'Choose PDF', exact: true });
  t.assert(await choose.isVisible().catch(() => false), 'Choose PDF button visible');
  t.assert(await choose.isEnabled().catch(() => false), 'Choose PDF button enabled');
  const fileCount = await page.locator('input[type="file"][accept*="pdf"]').count();
  t.assert(fileCount > 0, `PDF file input present (${fileCount})`);
  const hint = await page.locator('text=or drop a PDF here').first().textContent().catch(() => '');
  t.assert(/drop a PDF/i.test(hint || ''), `drop hint present: ${hint}`);

  // 2) PRIMARY real use case with OWN realistic input: upload sample.pdf (2 pages, known text)
  await t.uploadFirst(['sample.pdf']);

  const ready = await poll(async () => {
    const wsVisible = await page.locator('[data-workspace]').isVisible().catch(() => false);
    const canvas = await page.locator('[data-sheet] canvas').count().catch(() => 0);
    const preview = (await page.locator('[data-preview-status]').textContent().catch(() => '')) || '';
    const pageCount = (await page.locator('[data-page-count]').textContent().catch(() => '')) || '';
    return (wsVisible && canvas > 0 && /Page 1 ready/.test(preview) && /of 2/.test(pageCount))
      ? `${preview.trim()} | ${pageCount.trim()} | canvas=${canvas}` : null;
  }, 30000);
  t.note(`preview ready: ${ready}`);
  t.assert(!!ready, `workspace opened with Page 1 preview ready, 2 pages: ${ready}`);
  const previewImg = await page.getByRole('img', { name: 'Preview of page 1' }).isVisible().catch(() => false);
  t.assert(previewImg, 'Preview of page 1 image/canvas visible');
  const saveEnabledBefore = await page.locator('[data-save]').isEnabled().catch(() => true);
  t.assert(!saveEnabledBefore, 'Apply redactions disabled before any mark');

  // 3) Custom action: enter OUR OWN coordinates instead of sample/drawing defaults
  await page.getByText('Enter coordinates instead').click();
  await page.waitForTimeout(300);
  await page.getByLabel('Left (%)', { exact: true }).fill(COORDS.left);
  await page.getByLabel('Top (%)', { exact: true }).fill(COORDS.top);
  await page.getByLabel('Width (%)', { exact: true }).fill(COORDS.width);
  await page.getByLabel('Height (%)', { exact: true }).fill(COORDS.height);
  const filled = {};
  for (const k of Object.keys(COORDS)) {
    filled[k] = await page.locator(`input[name="${k}"]`).inputValue().catch(() => '');
  }
  t.note(`coordinate inputs: ${JSON.stringify(filled)}`);
  t.assert(filled.left === COORDS.left && filled.top === COORDS.top && filled.width === COORDS.width && filled.height === COORDS.height,
    `coordinate inputs hold custom values ${JSON.stringify(COORDS)}`);

  await t.clickButton(/Add redaction area/i);
  const oneMarked = await poll(async () => {
    const txt = (await page.locator('[data-mark-count]').textContent().catch(() => '')) || '';
    return /1 area marked/.test(txt) ? txt.trim() : null;
  }, 10000);
  t.note(`mark count after add: ${oneMarked}`);
  t.assert(!!oneMarked, `1 area marked after Add with custom coords`);
  const listText = (await page.locator('[data-marks]').textContent().catch(() => '')) || '';
  t.note(`marks list: ${listText.trim()}`);
  // pct formatting: 5%, 8%, 80%, 6%
  t.assert(/Area 1 · Page 1 — 5%, 8% · 80% × 6%/.test(listText), `marks list shows custom 5%/8% 80%x6% box: ${listText.trim()}`);
  const overlayCount1 = await page.locator('[data-overlay] .redact-mark').count();
  t.assert(overlayCount1 === 1, `redaction overlay has 1 black box on page 1 (count=${overlayCount1})`);
  const errBefore = (await page.locator('[data-error]').first().textContent().catch(() => '')) || '';
  t.assert(!errBefore.trim(), `no error after adding mark (error="${errBefore.trim()}")`);

  // Realistic customer step: same header box on every page (both pages have same header line)
  await page.getByRole('button', { name: 'Copy area 1 to every page' }).click();
  const twoMarked = await poll(async () => {
    const txt = (await page.locator('[data-mark-count]').textContent().catch(() => '')) || '';
    return /2 areas marked/.test(txt) ? txt.trim() : null;
  }, 10000);
  t.note(`mark count after copy-to-all: ${twoMarked}`);
  t.assert(!!twoMarked, '2 areas marked after Same box on every page');

  // Navigate to page 2 and verify the copied box is there
  await page.getByRole('button', { name: 'Next page' }).click();
  const page2 = await poll(async () => {
    const preview = (await page.locator('[data-preview-status]').textContent().catch(() => '')) || '';
    const marks = await page.locator('[data-overlay] .redact-mark').count().catch(() => 0);
    return (/Page 2 ready/.test(preview) && marks >= 1) ? `${preview.trim()} marks=${marks}` : null;
  }, 15000);
  t.note(`page2: ${page2}`);
  t.assert(!!page2, `page 2 preview ready with copied redaction box: ${page2}`);

  // Review readout (details)
  const reviewText = (await page.locator('[data-review-list]').textContent().catch(() => '')) || '';
  t.note(`review list: ${reviewText.trim()}`);
  t.assert(/Page 1 — left 5%, top 8%, 80% wide, 6% tall/.test(reviewText) && /Page 2 — left 5%, top 8%, 80% wide, 6% tall/.test(reviewText),
    'review list shows exact custom box on both pages');

  // 4) Primary action: Apply redactions
  await t.clickButton(/Apply redactions/i);
  const done = await poll(async () => {
    const status = (await page.locator('[data-status]').textContent().catch(() => '')) || '';
    const err = (await page.locator('[data-error]').textContent().catch(() => '')) || '';
    if (err.trim()) return `ERROR:${err.trim()}`;
    return /2 pages, 2 areas blacked out/.test(status) ? status.trim() : null;
  }, 45000);
  t.note(`apply status: ${done}`);
  t.assert(!!done && !String(done).startsWith('ERROR'), `Apply redactions completed: ${done}`);
  t.assert(/Redacted text is gone|no longer be selected/i.test(done || ''), 'status warns redacted text gone / no longer selectable');
  const dlVisible = await page.locator('[data-download]').isVisible().catch(() => false);
  const dlHref = await page.locator('[data-download]').getAttribute('href').catch(() => null);
  t.assert(dlVisible && !!dlHref && dlHref.startsWith('blob:'), `Download PDF link visible with blob href: ${dlHref}`);
  const dlName = await page.locator('[data-download]').getAttribute('download').catch(() => null);
  t.note(`download attr: ${dlName}`);

  // 5) Download and verify semantically: PDF magic, non-empty, original selectable text removed (rasterized)
  const clicked = await t.clickDownloadLink(/Download PDF/i);
  t.assert(clicked, 'Download PDF link clicked');
  await poll(async () => (t.downloads && t.downloads.length ? t.downloads.length : null), 8000);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured by harness');
  t.assert(saved.some((d) => d.magic === 'pdf' && d.bytes > 1000), `download is non-empty PDF >1k: ${JSON.stringify(saved)}`);
  t.assert(saved.some((d) => /redacted\.pdf$/i.test(d.name)), `download named *-redacted.pdf: ${saved.map((d) => d.name).join(',')}`);

  const pdfDl = saved.find((d) => d.magic === 'pdf');
  if (pdfDl) {
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'redact-pdf', pdfDl.name);
    let buf = null;
    try { buf = fs.readFileSync(dest); } catch (e) { t.note(`read download failed ${e}`); }
    t.assert(!!buf && buf.length > 1000, `saved file readable bytes=${buf ? buf.length : 0} at ${dest}`);
    if (buf) {
      t.assert(buf.subarray(0, 4).toString() === '%PDF', 'saved file starts with %PDF magic');
      const raw = buf.toString('latin1');
      // Inflate any Flate streams to search decoded text as a reader would
      let inflated = '';
      let idx = 0;
      while (true) {
        const s = buf.indexOf('stream\n', idx);
        if (s < 0) break;
        const start = s + 'stream\n'.length;
        const end = buf.indexOf('\nendstream', start);
        if (end < 0) break;
        try { inflated += zlib.inflateSync(buf.subarray(start, end)).toString('latin1') + '\n'; } catch {}
        idx = end + 10;
      }
      const hay = raw + '\n' + inflated;
      t.note(`raw/inflated len=${hay.length} hasPageOne=${hay.includes('Scribbleminds sample page one')} hasPageTwo=${hay.includes('Scribbleminds sample page two')}`);
      t.assert(!hay.includes('Scribbleminds sample page one'), 'redacted PDF does NOT contain original page-one selectable text (rasterized/blacked out)');
      t.assert(!hay.includes('Scribbleminds sample page two'), 'redacted PDF does NOT contain original page-two selectable text (rasterized/blacked out)');
      // Page count if dictionary is uncompressed (pdf-lib default)
      const countMatch = raw.match(/\/Count\s+(\d+)/);
      t.note(`pdf /Count match=${countMatch ? countMatch[0] : 'none (compressed?)'}`);
      if (countMatch) t.assert(countMatch[1] === '2', `downloaded PDF has 2 pages (/Count ${countMatch[1]})`);
    }
  }
  await t.screenshot().catch(() => {});
}
