import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export default async function run(t) {
  const NOTE = 'QA47 Check this figure now';
  await t.goto();
  await t.page.waitForTimeout(800);
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/Annotate PDF/i.test(h || ''), `heading is Annotate PDF (got: ${h})`);
  const chooseVisible = await t.page.getByRole('button', { name: 'Choose PDF', exact: true }).isVisible().catch(() => false);
  t.assert(chooseVisible, 'Choose PDF button visible');
  const hasFile = await t.page.locator('input[type="file"][accept*="pdf"]').count();
  t.assert(hasFile > 0, 'PDF file input present');

  // Upload our own realistic fixture (sample.pdf: 2 pages, known text)
  await t.uploadFirst(['sample.pdf']);
  // Poll until workspace/canvas ready (avoid waitSettled false-positive)
  let ready = false;
  for (let i = 0; i < 40; i++) {
    const ws = await t.page.locator('[data-workspace]').isVisible().catch(() => false);
    const canvas = await t.page.locator('[data-sheet] canvas').count().catch(() => 0);
    const body = await t.page.locator('body').innerText().catch(() => '');
    if (ws && canvas > 0 && /Page 1 ready/.test(body)) { ready = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(ready, 'workspace visible with canvas and Page 1 ready after upload');
  const kindLabels = await t.page.locator('[data-kind]').count();
  t.assert(kindLabels >= 5, `annotation kind radios present (${kindLabels})`);
  const saveVisible = await t.page.getByRole('button', { name: 'Save PDF', exact: true }).isVisible().catch(() => false);
  t.assert(saveVisible, 'Save PDF button visible in workspace');

  async function placeAt(fx, fy) {
    const before = await t.page.locator('[data-annotation]').count();
    const box = await t.page.locator('[data-overlay]').boundingBox();
    if (!box) throw new Error('overlay has no bounding box');
    await t.page.locator('[data-overlay]').click({ position: { x: box.width * fx, y: box.height * fy } });
    // poll for count increase
    for (let i = 0; i < 20; i++) {
      const c = await t.page.locator('[data-annotation]').count();
      if (c > before) return c;
      await t.page.waitForTimeout(250);
    }
    return await t.page.locator('[data-annotation]').count();
  }

  // 1) Default Highlight placement (customer default flow)
  const afterHighlight = await placeAt(0.15, 0.12);
  t.assert(afterHighlight >= 1, `highlight annotation placed (count=${afterHighlight})`);
  let listText = await t.page.locator('[data-annotations]').innerText().catch(() => '');
  t.note(`annotations after highlight: ${listText.slice(0, 300)}`);
  t.assert(/Highlight/i.test(listText), 'annotation list shows Highlight');

  // 2) CUSTOM note with our own text - this is the custom-action requirement
  await t.page.getByLabel('Note', { exact: true }).check();
  await t.page.locator('[data-note]').fill(NOTE);
  const noteVal = await t.page.locator('[data-note]').inputValue().catch(() => '');
  t.assert(noteVal === NOTE, `note text field holds custom value "${NOTE}"`);
  const afterNote = await placeAt(0.6, 0.6);
  t.assert(afterNote >= 2, `note annotation placed (count=${afterNote})`);
  listText = await t.page.locator('[data-annotations]').innerText().catch(() => '');
  t.note(`annotations after note: ${listText.slice(0, 400)}`);
  // List label is "Note 2 · page 1" (no text); the note chip + live position carry the text.
  const chipText = await t.page.locator('[data-annotation][data-kind="note"]').first().innerText().catch(() => '');
  const posText = await t.page.locator('[data-annotation-position]').innerText().catch(() => '');
  const chipAria = await t.page.locator('[data-annotation][data-kind="note"]').first().getAttribute('aria-label').catch(() => '');
  t.note(`note chip: ${chipText} | position: ${posText} | aria: ${chipAria}`);
  t.assert(chipText.includes(NOTE) || posText.includes(NOTE) || (chipAria || '').includes(NOTE), `placed note chip/position contains custom note "${NOTE}"`);
  t.assert(/Note/i.test(listText), 'annotation list shows Note');

  // 3) Rectangle as additional shape (realistic markup)
  await t.page.getByLabel('Rectangle', { exact: true }).check();
  const afterRect = await placeAt(0.55, 0.75);
  t.assert(afterRect >= 3, `rectangle annotation placed (count=${afterRect})`);

  // 4) Save PDF (primary action)
  await t.clickButton(/Save PDF/);
  let downloadVisible = false;
  let summary = '';
  for (let i = 0; i < 60; i++) {
    downloadVisible = await t.page.getByRole('link', { name: /Download PDF/ }).isVisible().catch(() => false);
    summary = await t.page.locator('[data-summary]').innerText().catch(() => '');
    const err = await t.page.locator('[data-error]').innerText().catch(() => '');
    if (downloadVisible) break;
    if (err && i > 5) { t.note(`save error poll: ${err}`); }
    await t.page.waitForTimeout(500);
  }
  t.assert(downloadVisible, 'Download PDF link appears after Save PDF');
  t.note(`summary: ${summary}`);
  // summary should reflect annotations (poll until non-empty or timeout above already waited)
  t.assert(summary.length > 0, `result summary present: ${summary.slice(0, 200)}`);

  // 5) Download and verify magic + size + semantic content
  const clicked = await t.clickDownloadLink(/Download PDF/);
  t.assert(clicked, 'Download PDF link clicked');
  await t.page.waitForTimeout(800);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured by harness');
  t.assert(saved.some((d) => d.bytes > 0), 'download non-empty');
  t.assert(saved.some((d) => d.magic === 'pdf'), `download magic is pdf (got ${saved.map((d) => d.magic).join(',')})`);
  const pdfDl = saved.find((d) => d.magic === 'pdf');
  if (pdfDl) {
    // Semantic: read saved file bytes from harness download dir
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-annotator', pdfDl.name);
    let rawHasNote = false;
    let rawHasOriginal = false;
    try {
      const buf = fs.readFileSync(dest);
      const rawText = buf.toString('latin1');
      rawHasOriginal = rawText.includes('Scribbleminds sample page one');
      // Annotations are drawn in a FlateDecode stream with hex-encoded text (<...> Tj).
      // Inflate every stream and decode hex strings - same semantic content a reader extracts.
      let inflated = '';
      let idx = 0;
      while (true) {
        const s = buf.indexOf('stream\n', idx);
        if (s < 0) break;
        const start = s + 'stream\n'.length;
        const end = buf.indexOf('\nendstream', start);
        if (end < 0) break;
        try { inflated += zlib.inflateSync(buf.subarray(start, end)).toString('latin1') + '\n'; } catch { /* uncompressed */ }
        idx = end + 10;
      }
      let decoded = inflated;
      for (const m of inflated.matchAll(/<([0-9a-fA-F\s]+)>\s*Tj/g)) {
        try { decoded += Buffer.from(m[1].replace(/\s+/g, ''), 'hex').toString('latin1') + '\n'; } catch { /* ignore */ }
      }
      rawHasNote = decoded.includes(NOTE) || rawText.includes(NOTE);
      t.note(`pdf bytes=${buf.length} inflatedHasNote=${rawHasNote} hasOriginal=${rawHasOriginal}`);
    } catch (e) {
      t.note(`read download failed: ${e}`);
    }
    t.assert(rawHasNote, `downloaded PDF content contains custom note "${NOTE}" (inflated/hex-decoded)`);
    t.assert(rawHasOriginal, 'downloaded PDF preserves original fixture text');
  }
  await t.screenshot().catch(() => {});
}
