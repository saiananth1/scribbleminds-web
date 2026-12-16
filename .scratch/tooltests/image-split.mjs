import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.assert(/split image/i.test(heading), `heading is Split Image...: "${heading}"`);
  t.note(`heading=${heading}`);

  // Controls a customer would see
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);
  const rowsCount = await t.page.locator('[name="rows"]').count();
  const colsCount = await t.page.locator('[name="cols"]').count();
  t.assert(rowsCount > 0, `rows field present (count=${rowsCount})`);
  t.assert(colsCount > 0, `cols field present (count=${colsCount})`);

  const runText = await t.page.locator('button[data-run], [data-wb-run]').first().textContent().catch(() => '');
  t.note(`run button text="${(runText || '').trim()}"`);
  t.assert(/split into zip/i.test(runText || ''), `primary "Split into ZIP" button present (got: "${(runText || '').trim()}")`);

  const bodyBefore = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/choose image/i.test(bodyBefore), 'Choose image label visible');
  t.assert(/\bRows\b/.test(bodyBefore), 'Rows label visible');
  t.assert(/\bColumns\b/.test(bodyBefore), 'Columns label visible');
  t.assert(/ZIP/i.test(bodyBefore), 'page mentions ZIP output');

  // Fixture dimensions (sample.png is 480x300 per harness generator)
  const srcBuf = fs.readFileSync(path.join(t.fixtures, 'sample.png'));
  t.assert(srcBuf[0] === 0x89 && srcBuf[1] === 0x50 && srcBuf[2] === 0x4e && srcBuf[3] === 0x47, 'fixture sample.png has PNG magic');
  const srcW = srcBuf.readUInt32BE(16);
  const srcH = srcBuf.readUInt32BE(20);
  t.note(`sample.png ${srcW}x${srcH} bytes=${srcBuf.length}`);
  t.assert(srcW === 480 && srcH === 300, `fixture sample.png is 480x300 (got ${srcW}x${srcH})`);

  // Custom realistic use case (NOT Try sample, NOT defaults 2x2):
  // slice a panoramic/store banner into 2 rows x 3 cols (e.g. Instagram carousel tiles)
  const ROWS = 2;
  const COLS = 3;
  const expTileW = Math.floor(srcW / COLS); // 160
  const expTileH = Math.floor(srcH / ROWS); // 150
  const expTiles = ROWS * COLS; // 6
  t.note(`custom grid rows=${ROWS} cols=${COLS} expected tiles=${expTiles} tile=${expTileW}x${expTileH}`);

  await t.uploadFirst(['sample.png']);
  await t.page.waitForTimeout(600);

  const fileVal = await t.page.locator('input[type="file"]').first().evaluate((el) =>
    Array.from(el.files || []).map((f) => `${f.name}:${f.size}`).join(','),
  ).catch(() => '');
  t.note(`selected files=${fileVal}`);
  t.assert(/sample\.png/.test(fileVal), `sample.png selected: ${fileVal}`);

  try { await t.fill('rows', String(ROWS)); } catch (e) { t.note(`fill rows failed: ${String(e).slice(0, 200)}`); await t.page.locator('input[name="rows"]').first().fill(String(ROWS)); }
  try { await t.fill('cols', String(COLS)); } catch (e) { t.note(`fill cols failed: ${String(e).slice(0, 200)}`); await t.page.locator('input[name="cols"]').first().fill(String(COLS)); }
  await t.page.waitForTimeout(300);

  const rowsVal = await t.page.locator('[name="rows"]').first().inputValue().catch(() => '');
  const colsVal = await t.page.locator('[name="cols"]').first().inputValue().catch(() => '');
  t.note(`rows=${rowsVal} cols=${colsVal}`);
  t.assert(String(rowsVal) === String(ROWS), `rows field holds ${ROWS} (got "${rowsVal}")`);
  t.assert(String(colsVal) === String(COLS), `cols field holds ${COLS} (got "${colsVal}")`);

  // Run the way a customer would
  try {
    await t.clickButton(/split into zip/i);
  } catch (e) {
    t.note(`normal Split click blocked (${String(e).slice(0, 160)}), retrying force`);
    await t.page.locator('button[data-run], [data-wb-run]').first().click({ force: true, timeout: 10000 });
  }

  // Poll for the real result: waitSettled() can return early on the placeholder
  // output text, so wait for the "Sliced into..." meta / zip download link / preview.
  let settledKind = 'timeout';
  let settledError = '';
  for (let i = 0; i < 60; i++) {
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { settledKind = 'error'; settledError = errNow; break; }
    const ready = await t.page.evaluate(() => {
      const meta = (document.querySelector('[data-wb-meta]')?.textContent || '').trim();
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && a.hasAttribute('download'));
      const hasImg = !!document.querySelector('[data-wb-output] img');
      return hasDl || hasImg || /sliced into/i.test(meta);
    }).catch(() => false);
    if (ready) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled(polled): ${settledKind} error=${settledError}`);
  if (settledKind === 'error') {
    t.assert(false, `tool error: ${settledError}`);
    return;
  }
  t.assert(settledKind === 'output', 'split produced output/download');

  // Also exercise harness waitSettled now that output exists
  const settled = await t.waitSettled(10000).catch(() => ({ kind: 'output', output: '' }));
  t.note(`waitSettled kind=${settled.kind} output=${(settled.output || '').slice(0, 300)}`);

  const meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
  const outputText = await t.outputText().catch(() => '');
  const body = await t.page.evaluate(() => document.body.innerText || '');
  const combined = `${meta || ''} ${outputText || ''} ${body}`;
  t.note(`meta="${(meta || '').trim()}"`);
  t.assert(new RegExp(`Sliced into\\s+${expTiles}\\s+tiles`, 'i').test(combined), `meta says Sliced into ${expTiles} tiles`);
  t.assert(new RegExp(`${expTileW}\\s*[\\u00d7x]\\s*${expTileH}\\s*px`, 'i').test(combined), `meta says ${expTileW} x ${expTileH} px each`);

  // Preview tile (tile-r1-c1.png) should be rendered and sized correctly
  const preview = await t.page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('[data-wb-output] img')];
    const img = imgs[imgs.length - 1];
    if (!img) return { ok: false, reason: 'no preview img', count: 0 };
    if (!img.complete || !img.naturalWidth) await new Promise((r) => { img.onload = r; img.onerror = r; setTimeout(r, 3000); });
    return { ok: true, w: img.naturalWidth, h: img.naturalHeight, alt: img.alt || '', count: imgs.length };
  }).catch((e) => ({ ok: false, reason: String(e).slice(0, 300), count: 0 }));
  t.note(`preview=${JSON.stringify(preview)}`);
  t.assert(!!preview.ok && preview.count > 0, `preview tile rendered (count=${preview.count})`);
  if (preview.ok) {
    t.assert(preview.w === expTileW && preview.h === expTileH, `preview tile is ${expTileW}x${expTileH} (got ${preview.w}x${preview.h})`);
  }

  // Download the ZIP (first download link) and verify semantically
  const dlLinkCount = await t.page.getByRole('link', { name: /Download sample-tiles\.zip/i }).count();
  t.note(`zip download link count=${dlLinkCount}`);
  t.assert(dlLinkCount > 0, 'Download sample-tiles.zip link present');

  const clicked = await t.clickDownloadLink(/sample-tiles\.zip/i);
  t.note(`clickDownloadLink(zip)=${clicked}`);
  t.assert(clicked, 'zip download link clicked via clickDownloadLink');
  await t.page.waitForTimeout(800);

  const saved = await t.saveDownloads();
  t.note(`savedDownloads=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured via clickDownloadLink+saveDownloads (count=${saved.length})`);
  const zipDl = saved.find((d) => /tiles\.zip$/i.test(d.name || '')) || saved[0];
  if (zipDl) {
    t.assert(zipDl.bytes > 1000, `zip non-empty (${zipDl.bytes} bytes, name=${zipDl.name})`);
    t.assert(zipDl.magic === 'zip', `zip magic is zip (got ${zipDl.magic})`);
    t.assert(/sample-tiles\.zip$/i.test(zipDl.name || ''), `zip filename is sample-tiles.zip (got ${zipDl.name})`);

    try {
      const dest = path.join(process.cwd(), '.scratch', 'downloads', 'image-split', zipDl.name);
      const buf = fs.readFileSync(dest);
      t.assert(buf[0] === 0x50 && buf[1] === 0x4b, `zip starts with PK (bytes=${buf.length})`);

      // Parse stored (uncompressed) local file headers
      const entries = [];
      let off = 0;
      while (off + 30 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) {
        const compSize = buf.readUInt32LE(off + 18);
        const nameLen = buf.readUInt16LE(off + 26);
        const extraLen = buf.readUInt16LE(off + 28);
        const name = buf.subarray(off + 30, off + 30 + nameLen).toString('utf8');
        const dataStart = off + 30 + nameLen + extraLen;
        const data = buf.subarray(dataStart, dataStart + compSize);
        entries.push({ name, size: compSize, data });
        off = dataStart + compSize;
      }
      t.note(`zip entries=${entries.map((e) => `${e.name}:${e.size}`).join(', ')}`);
      t.assert(entries.length === expTiles, `zip contains exactly ${expTiles} tiles (got ${entries.length})`);

      const expectedNames = [];
      for (let r = 1; r <= ROWS; r++) for (let c = 1; c <= COLS; c++) expectedNames.push(`tile-r${r}-c${c}.png`);
      for (let i = 0; i < expectedNames.length; i++) {
        const e = entries[i];
        t.assert(!!e && e.name === expectedNames[i], `entry[${i}] is ${expectedNames[i]} (got ${e ? e.name : 'missing'})`);
      }
      for (const e of entries) {
        const isPng = e.data.length > 24 && e.data[0] === 0x89 && e.data[1] === 0x50 && e.data[2] === 0x4e && e.data[3] === 0x47;
        t.assert(isPng, `${e.name} has PNG magic`);
        if (isPng) {
          const w = e.data.readUInt32BE(16);
          const h = e.data.readUInt32BE(20);
          t.assert(w === expTileW && h === expTileH, `${e.name} IHDR is ${expTileW}x${expTileH} (got ${w}x${h})`);
        }
      }
    } catch (err) {
      t.note(`zip parse failed: ${String(err).slice(0, 300)}`);
      t.assert(false, `could parse saved zip for semantic check: ${String(err).slice(0, 160)}`);
    }
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);

  await t.screenshot().catch(() => {});
}
