import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const CUSTOM = 'QA REVIEW 731';

function pdfContains(buf, needle) {
  const raw = buf.toString('latin1');
  const hex = Buffer.from(needle, 'ascii').toString('hex').toUpperCase();
  if (raw.includes(needle)) return 'raw';
  if (raw.toUpperCase().includes(hex)) return 'raw-hex';
  // Try inflating any FlateDecode streams in the file.
  let idx = 0;
  while (true) {
    const s = raw.indexOf('stream', idx);
    if (s < 0) break;
    let start = s + 'stream'.length;
    if (raw[start] === '\r') start++;
    if (raw[start] === '\n') start++;
    const end = raw.indexOf('endstream', start);
    if (end < 0) break;
    const chunk = buf.subarray(start, end);
    // Trim a trailing newline that belongs to the endstream delimiter.
    let trimmed = chunk;
    if (trimmed[trimmed.length - 1] === 0x0a) trimmed = trimmed.subarray(0, trimmed.length - 1);
    if (trimmed[trimmed.length - 1] === 0x0d) trimmed = trimmed.subarray(0, trimmed.length - 1);
    for (const cand of [chunk, trimmed]) {
      try {
        const out = zlib.inflateSync(cand).toString('latin1');
        if (out.includes(needle)) return 'inflated';
        if (out.toUpperCase().includes(hex)) return 'inflated-hex';
      } catch { /* not flate */ }
    }
    idx = end + 9;
  }
  return null;
}

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.assert(/watermark pdf/i.test(h), `heading is Watermark PDF: ${h}`);
  t.note(`heading: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `file input present (count=${fileCount})`);

  const textCount = await t.page.locator('input[name="text"]').count();
  t.assert(textCount >= 1, `watermark text input present (count=${textCount})`);

  const accept = fileCount ? await t.page.locator('input[type="file"]').first().getAttribute('accept') : '';
  t.note(`file accept: ${accept}`);
  t.assert(/pdf/i.test(accept || ''), `file input accepts PDF (accept=${accept})`);

  const runBtn = t.page.getByRole('button', { name: /Add watermark/i }).first();
  // Workspace (and its run button) is hidden until a file is chosen, so the
  // accessible-role count is legitimately 0 pre-upload; check the DOM button
  // now and the visible/enabled role button after upload below.
  const domBtnTexts = await t.page.locator('button[data-run]').evaluateAll(els => els.map(e => (e.textContent || '').trim())).catch(() => []);
  t.assert(domBtnTexts.some(x => /add watermark/i.test(x)), `primary "Add watermark" button in DOM pre-upload: ${JSON.stringify(domBtnTexts)}`);

  // Primary real use case: own PDF (harness sample.pdf, 2 pages) + custom stamp.
  await t.uploadFirst(['sample.pdf']);

  // Poll until selection shows sample.pdf (not just upload call returning).
  await t.page.waitForFunction(() => {
    const files = document.querySelector('[data-files]');
    return files && /sample\.pdf/i.test(files.textContent || '');
  }, null, { timeout: 15000 }).catch(() => {});
  const filesText = await t.page.locator('[data-files]').first().textContent().catch(() => '');
  t.assert(/sample\.pdf/i.test(filesText || ''), `selected file shown: ${(filesText || '').trim().slice(0, 120)}`);

  await t.fill('text', CUSTOM);

  // Poll until preview/counter reflect OUR custom input (avoid placeholder false positives).
  await t.page.waitForFunction((custom) => {
    const overlays = [...document.querySelectorAll('[data-watermark-preview] span')].map(e => (e.textContent || '').trim());
    return overlays.length > 0 && overlays.every(x => x === custom);
  }, CUSTOM, { timeout: 15000 }).catch(() => {});

  const overlayTexts = await t.page.evaluate(() =>
    [...document.querySelectorAll('[data-watermark-preview] span')].map(e => (e.textContent || '').trim()));
  t.assert(overlayTexts.length >= 1 && overlayTexts.every(x => x === CUSTOM),
    `preview overlay shows custom watermark on page(s): ${JSON.stringify(overlayTexts)}`);

  const counter = await t.page.locator('[data-stamp-counter]').first().textContent().catch(() => '');
  t.assert((counter || '').trim() === `${CUSTOM.length} / 80`,
    `character counter reflects custom text: "${(counter || '').trim()}"`);

  // Scope note should say 2 pages for sample.pdf once preview renders; poll briefly.
  let scope = '';
  for (let i = 0; i < 20; i++) {
    scope = await t.page.locator('[data-stamp-scope]').first().textContent().catch(() => '');
    if (/all 2 pages/i.test(scope || '')) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`scope note: ${(scope || '').trim()}`);
  t.assert(/Applied to all 2 pages\./i.test(scope || ''), `scope note says applied to all 2 pages: "${(scope || '').trim()}"`);

  const enabled = await runBtn.isEnabled().catch(() => false);
  t.assert(enabled, '"Add watermark" button enabled after file + custom text');

  await t.clickButton(/Add watermark/i);

  // Poll until the RESULT reflects our custom input (result note / filename), not defaults.
  let resultText = '';
  let statusText = '';
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    resultText = await t.page.evaluate(() => {
      const r = document.querySelector('[data-results]');
      return r ? (r.textContent || '') : '';
    }).catch(() => '');
    statusText = await t.page.locator('[data-status]').first().textContent().catch(() => '');
    if (/sample-watermarked\.pdf/i.test(resultText) && resultText.includes(CUSTOM)) break;
    const err = await t.errorText().catch(() => '');
    if (err && /watermark|unavailable|characters/i.test(err) && Date.now() > deadline - 5000) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`status: ${(statusText || '').trim()} | result: ${(resultText || '').replace(/\s+/g, ' ').trim().slice(0, 300)}`);

  const errText = await t.errorText().catch(() => '');
  t.assert(!errText, `no error shown after run${errText ? `: ${errText}` : ''}`);
  t.assert(/ready to download/i.test(statusText || ''), `status says output ready: "${(statusText || '').trim()}"`);
  t.assert(/sample-watermarked\.pdf/i.test(resultText), 'result names sample-watermarked.pdf');
  t.assert(resultText.includes(CUSTOM), `result note contains custom watermark "${CUSTOM}"`);
  t.assert(/Stamped with/i.test(resultText) && /all 2 pages/i.test(resultText),
    'result note says stamped on all 2 pages');

  // Download and semantically verify the PDF bytes contain our exact stamp text.
  const clicked = await t.clickDownloadLink(/Download PDF/i).catch(() => false);
  if (!clicked) await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${clicked}`);
  await t.page.waitForTimeout(800);

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, `download captured (count=${saved.length})`);
  if (saved.length) {
    t.assert(saved[0].magic === 'pdf', `download magic is pdf (magic=${saved[0].magic}, name=${saved[0].name})`);
    t.assert(saved[0].bytes > 0, `download non-empty (bytes=${saved[0].bytes})`);
    t.assert(/sample-watermarked\.pdf/i.test(saved[0].name), `download filename is sample-watermarked.pdf (${saved[0].name})`);

    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'watermark-pdf', saved[0].name);
    let found = null;
    let bytes = 0;
    try {
      const buf = fs.readFileSync(dest);
      bytes = buf.length;
      found = pdfContains(buf, CUSTOM);
    } catch (e) {
      t.note(`pdf read error: ${String(e).slice(0, 200)} dest=${dest}`);
    }
    t.assert(bytes > 0, `downloaded file readable on disk (bytes=${bytes})`);
    t.assert(found !== null, `downloaded PDF content contains exact custom stamp "${CUSTOM}" (via=${found})`);
  }
}
