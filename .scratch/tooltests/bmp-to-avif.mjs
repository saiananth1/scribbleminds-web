import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/bmp\s*to\s*avif/i.test(h || ''), `heading is BMP to AVIF: ${h}`);

  const controls = await t.page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    const inputs = [...document.querySelectorAll('input')].map((i) => ({
      type: i.type, name: i.getAttribute('name') || '', id: i.id || '',
      accept: i.getAttribute('accept') || '', value: i.value,
    }));
    const body = document.body.innerText || '';
    return { btns, inputs, hasBmpHint: /BMP \(\.bmp\)/.test(body), hasQuality: /AVIF quality/.test(body) };
  }).catch((e) => ({ error: String(e) }));
  t.note(`controls: ${JSON.stringify(controls).slice(0, 1500)}`);
  t.assert((controls.inputs || []).some((i) => i.type === 'file' && /\.bmp/i.test(i.accept || '')), 'BMP file upload input present');
  t.assert(controls.hasBmpHint, 'page shows BMP (.bmp) source hint');
  t.assert((controls.btns || []).some((b) => /convert bmp to avif/i.test(b)), 'Convert BMP to AVIF button present');

  // --- Generate a REAL custom BMP (no BMP fixture exists) ---
  // Distinctive odd dimensions 213x147, gradient + white band + yellow circle, 24-bit uncompressed BMP.
  const W = 213, H = 147;
  const rowSize = Math.ceil((W * 3) / 4) * 4;
  const imgSize = rowSize * H;
  const fileSize = 54 + imgSize;
  const bmp = Buffer.alloc(fileSize);
  bmp.write('BM', 0, 'ascii');
  bmp.writeUInt32LE(fileSize, 2);
  bmp.writeUInt32LE(54, 10); // pixel data offset
  bmp.writeUInt32LE(40, 14); // BITMAPINFOHEADER
  bmp.writeInt32LE(W, 18);
  bmp.writeInt32LE(H, 22); // positive = bottom-up
  bmp.writeUInt16LE(1, 26); // planes
  bmp.writeUInt16LE(24, 28); // bpp
  bmp.writeUInt32LE(0, 30); // BI_RGB uncompressed
  bmp.writeUInt32LE(imgSize, 34);
  bmp.writeInt32LE(2835, 38);
  bmp.writeInt32LE(2835, 42);
  for (let y = 0; y < H; y++) { // y from bottom
    const rowOff = 54 + y * rowSize;
    for (let x = 0; x < W; x++) {
      let r = Math.round((x / W) * 255);
      let g = Math.round((y / H) * 200);
      let b = 128;
      if (y > 55 && y < 90 && x > 30 && x < 180) { r = 255; g = 255; b = 255; } // white band
      const dx = x - 165, dy = y - 105;
      if (dx * dx + dy * dy < 28 * 28) { r = 245; g = 158; b = 11; } // amber circle
      const off = rowOff + x * 3;
      bmp[off] = b; bmp[off + 1] = g; bmp[off + 2] = r; // BGR
    }
  }
  const bmpName = 'custom-bmp-to-avif.bmp';
  const bmpPath = path.join(t.fixtures, bmpName);
  fs.writeFileSync(bmpPath, bmp);
  t.assert(bmp.subarray(0, 2).toString() === 'BM' && bmp.length === fileSize && fileSize > 20000, `generated real BMP ${W}x${H} 24-bit, ${fileSize} bytes at ${bmpPath}`);

  // --- Upload custom BMP (primary real use case, not Try sample) ---
  await t.uploadFirst([bmpPath]);
  await t.page.waitForTimeout(800);

  // Wait until file is recognized / Convert button enabled
  let recognized = false;
  for (let i = 0; i < 20; i++) {
    const state = await t.page.evaluate(() => {
      const txt = document.body.innerText || '';
      const btn = [...document.querySelectorAll('button')].find((b) => /convert bmp to avif/i.test(b.textContent || ''));
      return { hasName: txt.includes('custom-bmp-to-avif.bmp'), btnDisabled: btn ? btn.disabled : null, has213: /213/.test(txt) };
    }).catch(() => null);
    t.note(`after-upload poll ${i}: ${JSON.stringify(state)}`);
    if (state && state.hasName) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognized, 'uploaded custom BMP filename is shown/recognized');

  // Custom option: AVIF quality 90 (non-default 85)
  try {
    await t.fill('quality', '90');
    t.note('quality set to 90 via t.fill');
  } catch (e) {
    t.note(`t.fill(quality,90) failed: ${String(e).slice(0, 200)}`);
    try {
      const q = t.page.locator('input[name="quality"]').first();
      if (await q.count()) { await q.fill('90'); t.note('quality set via locator'); }
    } catch (e2) { t.note(`quality fallback failed: ${String(e2).slice(0, 150)}`); }
  }
  const qVal = await t.page.locator('input[name="quality"]').first().inputValue().catch(() => '');
  t.note(`quality field value: ${qVal}`);
  t.assert(qVal === '90', `quality field set to 90 (got "${qVal}")`);

  // --- Click primary Convert button like a customer ---
  let clicked = false;
  try {
    const btn = t.page.getByRole('button', { name: /convert bmp to avif/i }).first();
    await btn.waitFor({ state: 'visible', timeout: 10000 });
    // wait enabled if possible
    for (let i = 0; i < 20; i++) { if (await btn.isEnabled().catch(() => false)) break; await t.page.waitForTimeout(400); }
    await btn.click({ timeout: 5000 });
    clicked = true;
  } catch (e) {
    t.note(`primary click failed: ${String(e).slice(0, 300)}`);
  }
  t.note(`primary Convert BMP to AVIF clicked: ${clicked}`);
  t.assert(clicked, 'clicked primary Convert BMP to AVIF button');

  // --- Poll until output reflects OUR custom BMP conversion (not placeholder) ---
  let settled = null;
  for (let i = 0; i < 120; i++) {
    const err = await t.errorText().catch(() => '');
    const out = await t.outputText().catch(() => '');
    const info = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || ''));
      const txt = document.body.innerText || '';
      return {
        dl: a ? { text: (a.textContent || '').trim().slice(0, 120), href: (a.getAttribute('href') || '').slice(0, 60), download: a.getAttribute('download') || '' } : null,
        mentionsAvif: /\.avif/i.test(txt),
        mentionsCustom: /custom-bmp-to-avif/i.test(txt),
      };
    }).catch(() => null);
    if (err) { settled = { kind: 'error', error: err, out, info }; break; }
    if (info && info.dl && info.mentionsAvif) { settled = { kind: 'output', out, info }; break; }
    if (t.downloads && t.downloads.length) { settled = { kind: 'output', out, info }; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled: ${JSON.stringify(settled)}`);
  t.assert(settled && settled.kind === 'output', `produced output for custom BMP (kind=${settled && settled.kind})`);
  if (settled && settled.kind === 'error') { t.assert(false, `tool error: ${settled.error}`); return; }

  const outText = (settled && settled.out) || '';
  t.note(`outputText: ${outText.slice(0, 400)}`);

  // --- Capture download like a customer ---
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${dlClicked}`);
  await t.page.waitForTimeout(1200);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (${saved.length})`);
  t.assert(dlClicked || saved.length > 0, 'download link was clickable / download captured');

  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
    t.assert(saved.some((d) => /\.avif$/i.test(d.name)), `download filename ends .avif (got ${saved.map((d) => d.name).join(',')})`);
    // Semantic verify: read file bytes directly
    const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'bmp-to-avif');
    const avifEntry = saved.find((d) => /\.avif$/i.test(d.name)) || saved[0];
    const fpath = path.join(dlDir, avifEntry.name);
    if (fs.existsSync(fpath)) {
      const buf = fs.readFileSync(fpath);
      const ftyp = buf.length >= 12 ? buf.subarray(4, 8).toString() : '';
      const brand = buf.length >= 12 ? buf.subarray(8, 12).toString() : '';
      t.note(`avif header: ftyp="${ftyp}" brand="${brand}" bytes=${buf.length} hex=${buf.subarray(0, 16).toString('hex')}`);
      t.assert(ftyp === 'ftyp', `AVIF ISOBMFF ftyp box present (got "${ftyp}")`);
      t.assert(/avif|avis|mif1|msf1|miaf/i.test(brand), `AVIF brand present (got "${brand}")`);
      t.assert(buf.length > 200, `AVIF download >200 bytes (got ${buf.length})`);
      // Parse ispe box for dimensions — must match our custom BMP 213x147
      const idx = buf.indexOf(Buffer.from('ispe'));
      let dims = null;
      if (idx >= 0 && buf.length >= idx + 16) {
        const w = buf.readUInt32BE(idx + 8);
        const hgt = buf.readUInt32BE(idx + 12);
        dims = { w, hgt };
      }
      t.note(`ispe dims: ${JSON.stringify(dims)}`);
      t.assert(dims && dims.w === W && dims.hgt === H, `AVIF dimensions match custom BMP ${W}x${H} (got ${dims ? dims.w + 'x' + dims.hgt : 'none'})`);
    } else {
      t.assert(false, `downloaded file readable at ${fpath}`);
    }
  }
}
