import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  // --- Generate a REAL custom BMP (no standard BMP fixture; distinct dims/colours) ---
  // 317x211, 24-bit uncompressed bottom-up BMP. Top-left blue, white band, amber circle.
  const W = 317, H = 211;
  const rowSize = Math.ceil((W * 3) / 4) * 4;
  const imgSize = rowSize * H;
  const fileSize = 54 + imgSize;
  const bmp = Buffer.alloc(fileSize);
  bmp.write('BM', 0, 'ascii');
  bmp.writeUInt32LE(fileSize, 2);
  bmp.writeUInt32LE(54, 10);
  bmp.writeUInt32LE(40, 14);
  bmp.writeInt32LE(W, 18);
  bmp.writeInt32LE(H, 22); // positive = bottom-up
  bmp.writeUInt16LE(1, 26);
  bmp.writeUInt16LE(24, 28);
  bmp.writeUInt32LE(0, 30); // BI_RGB
  bmp.writeUInt32LE(imgSize, 34);
  bmp.writeInt32LE(2835, 38);
  bmp.writeInt32LE(2835, 42);
  for (let yTop = 0; yTop < H; yTop++) {
    const yBottom = H - 1 - yTop;
    const rowOff = 54 + yBottom * rowSize;
    for (let x = 0; x < W; x++) {
      let r = Math.round((x / W) * 255);
      let g = Math.round((yTop / H) * 180);
      let b = 200;
      if (yTop > 88 && yTop < 122 && x > 20 && x < 205) { r = 255; g = 255; b = 255; }
      const dx = x - 260, dy = yTop - 160;
      if (dx * dx + dy * dy < 30 * 30) { r = 245; g = 158; b = 11; }
      const off = rowOff + x * 3;
      bmp[off] = b; bmp[off + 1] = g; bmp[off + 2] = r; // BGR
    }
  }
  const bmpName = 'custom-bmp-to-webp-qa.bmp';
  const bmpPath = path.join(t.fixtures, bmpName);
  fs.writeFileSync(bmpPath, bmp);
  t.assert(bmp.subarray(0, 2).toString() === 'BM' && bmp.length === fileSize && fileSize > 100000,
    `generated real BMP ${W}x${H} 24-bit, ${fileSize} bytes at ${bmpPath}`);
  t.note(`BMP ${W}x${H} bytes=${bmp.length}`);

  // --- (1) Open page, verify heading/controls like a customer ---
  await t.goto();
  await t.page.waitForTimeout(800);
  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/BMP\s+to\s+WebP/i.test(heading || ''), `heading is BMP to WebP: "${heading}"`);

  const controls = await t.page.evaluate(() => {
    const inputs = [...document.querySelectorAll('input')].map((i) => ({
      type: i.type, name: i.getAttribute('name') || '', id: i.id || '',
      accept: i.getAttribute('accept') || '',
    }));
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    const body = document.body.innerText || '';
    const qLabel = document.querySelector('label[for="field-quality"]');
    return { inputs, btns, hasBmpHint: /BMP \(\.bmp\)/.test(body), hasQuality: /WebP quality/.test((qLabel && qLabel.textContent) || '') || /WebP quality/.test(document.body.textContent || '') };
  }).catch((e) => ({ error: String(e) }));
  t.note(`controls: ${JSON.stringify(controls).slice(0, 1500)}`);
  t.assert((controls.inputs || []).some((i) => i.type === 'file' && /\.bmp/i.test(i.accept || '')), 'BMP file upload input present');
  t.assert(controls.hasBmpHint, 'page shows BMP (.bmp) source hint');
  t.assert((controls.inputs || []).some((i) => i.name === 'width'), 'Width (px) field present (name=width)');
  t.assert((controls.inputs || []).some((i) => i.name === 'height'), 'Height (px) field present (name=height)');
  t.assert((controls.inputs || []).some((i) => i.name === 'quality'), 'WebP quality field present (name=quality)');
  t.assert(controls.hasQuality, 'page shows WebP quality label/hint');
  t.assert((controls.btns || []).some((b) => /convert bmp to webp/i.test(b)), 'Convert BMP to WebP button present');

  // --- (2) Upload MY custom BMP (primary real use case, not Try sample) ---
  await t.uploadFirst([bmpPath]);
  await t.page.waitForTimeout(800);

  let recognized = false;
  for (let i = 0; i < 20; i++) {
    const state = await t.page.evaluate(() => {
      const txt = document.body.innerText || '';
      const btn = [...document.querySelectorAll('button')].find((b) => /convert bmp to webp/i.test(b.textContent || ''));
      return { hasName: txt.includes('custom-bmp-to-webp-qa.bmp'), btnDisabled: btn ? btn.disabled : null };
    }).catch(() => null);
    t.note(`after-upload poll ${i}: ${JSON.stringify(state)}`);
    if (state && state.hasName) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognized, 'uploaded custom BMP filename is shown/recognized');

  // Custom option: WebP quality 82 (non-default blank/lossless) — proves settings path exercised.
  // Width/height left blank so original 317x211 must be preserved.
  try {
    await t.fill('quality', '82');
    t.note('quality set to 82 via t.fill');
  } catch (e) {
    t.note(`t.fill(quality,82) failed: ${String(e).slice(0, 200)}`);
    try {
      const q = t.page.locator('input[name="quality"]').first();
      if (await q.count()) { await q.fill('82'); t.note('quality set via locator fallback'); }
    } catch (e2) { t.note(`quality fallback failed: ${String(e2).slice(0, 150)}`); }
  }
  const qVal = await t.page.locator('input[name="quality"]').first().inputValue().catch(() => '');
  t.note(`quality field value: ${qVal}`);
  t.assert(qVal === '82', `quality field set to custom value 82 (got "${qVal}")`);

  // --- (3) Click primary Convert button like a customer ---
  let clicked = false;
  try {
    const btn = t.page.getByRole('button', { name: /convert bmp to webp/i }).first();
    await btn.waitFor({ state: 'visible', timeout: 10000 });
    for (let i = 0; i < 20; i++) { if (await btn.isEnabled().catch(() => false)) break; await t.page.waitForTimeout(400); }
    await btn.click({ timeout: 5000 });
    clicked = true;
  } catch (e) {
    t.note(`primary click via getByRole failed: ${String(e).slice(0, 300)}`);
    try { await t.clickButton(/Convert BMP to WebP/i); clicked = true; } catch (e2) { t.note(`clickButton fallback failed: ${String(e2).slice(0, 200)}`); }
  }
  t.note(`primary Convert BMP to WebP clicked: ${clicked}`);
  t.assert(clicked, 'clicked primary Convert BMP to WebP button');

  // --- Poll until output reflects OUR custom BMP (avoid waitSettled placeholder false-positive) ---
  let settled = null;
  for (let i = 0; i < 120; i++) {
    const err = await t.errorText().catch(() => '');
    const out = await t.outputText().catch(() => '');
    const info = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || ''));
      const txt = document.body.innerText || '';
      return {
        dl: a ? { text: (a.textContent || '').trim().slice(0, 160), href: (a.getAttribute('href') || '').slice(0, 60), download: a.getAttribute('download') || '' } : null,
        mentionsWebp: /\.webp/i.test(txt),
        mentionsCustom: /custom-bmp-to-webp/i.test(txt),
      };
    }).catch(() => null);
    if (err) { settled = { kind: 'error', error: err, out, info }; break; }
    // Require a download anchor with blob/download semantics AND webp mention tied to our file
    if (info && info.dl && (info.dl.href.startsWith('blob:') || info.dl.download) && info.mentionsWebp) { settled = { kind: 'output', out, info }; break; }
    if (t.downloads && t.downloads.length) { settled = { kind: 'output', out, info }; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled: ${JSON.stringify(settled)}`);
  t.assert(settled && settled.kind === 'output', `produced output for custom BMP (kind=${settled && settled.kind})`);
  if (settled && settled.kind === 'error') { t.assert(false, `tool error: ${settled.error}`); return; }
  t.note(`outputText: ${((settled && settled.out) || '').slice(0, 400)}`);

  // --- (4) Capture download like a customer + semantic verification ---
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${dlClicked}`);
  await t.page.waitForTimeout(1500);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (${saved.length})`);
  t.assert(saved.some((d) => /\.webp$/i.test(d.name)), `download filename ends .webp (got ${saved.map((d) => d.name).join(',')})`);

  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
    t.assert(saved.some((d) => d.magic === 'webp'), `download magic is webp (RIFF/WEBP) (got ${saved.map((d) => d.magic).join(',')})`);
    const webpEntry = saved.find((d) => /\.webp$/i.test(d.name)) || saved[0];
    const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'bmp-to-webp');
    const fpath = path.join(dlDir, webpEntry.name);
    t.assert(fs.existsSync(fpath), `downloaded file readable at ${fpath}`);
    if (fs.existsSync(fpath)) {
      const buf = fs.readFileSync(fpath);
      const riff = buf.length >= 12 ? buf.subarray(0, 4).toString() : '';
      const webpTag = buf.length >= 12 ? buf.subarray(8, 12).toString() : '';
      t.note(`webp header: RIFF="${riff}" tag="${webpTag}" bytes=${buf.length} hex=${buf.subarray(0, 16).toString('hex')}`);
      t.assert(riff === 'RIFF' && webpTag === 'WEBP', `WebP RIFF/WEBP magic present (got "${riff}"/"${webpTag}")`);
      t.assert(buf.length > 500, `WebP download >500 bytes (got ${buf.length})`);
      t.assert(buf.length < bmp.length, `WebP (${buf.length}B) smaller than source BMP (${bmp.length}B)`);

      // Decode and verify dimensions + colours match OUR custom BMP (not sample/default)
      const dims = await t.page.evaluate(async (b64data) => {
        const bytes = Uint8Array.from(atob(b64data), (c) => c.charCodeAt(0));
        const blob = new Blob([bytes], { type: 'image/webp' });
        const bmpImg = await createImageBitmap(blob);
        const c = document.createElement('canvas');
        c.width = bmpImg.width; c.height = bmpImg.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(bmpImg, 0, 0);
        const tl = ctx.getImageData(8, 8, 1, 1).data;
        const band = ctx.getImageData(100, 105, 1, 1).data;
        const circ = ctx.getImageData(260, 160, 1, 1).data;
        return { w: bmpImg.width, h: bmpImg.height, tl: [tl[0], tl[1], tl[2]], band: [band[0], band[1], band[2]], circ: [circ[0], circ[1], circ[2]] };
      }, buf.toString('base64')).catch((e) => ({ error: String(e).slice(0, 300) }));
      t.note(`decoded WebP: ${JSON.stringify(dims)}`);
      t.assert(dims && dims.w === W && dims.h === H, `output dimensions ${dims?.w}x${dims?.h} match custom BMP ${W}x${H} (got ${dims ? dims.w + 'x' + dims.h : 'none'})`);
      if (dims && dims.tl) {
        const [r, g, b] = dims.tl;
        t.assert(b > r + 50 && b > 120, `top-left pixel is blue-ish r=${r} g=${g} b=${b} (custom gradient, not blank)`);
      }
      if (dims && dims.circ) {
        const [r, g, b] = dims.circ;
        t.assert(r > 180 && g > 90 && g < 210 && b < 80, `amber circle pixel r=${r} g=${g} b=${b} (custom drawing preserved)`);
      }
      if (dims && dims.band) {
        const [r, g, b] = dims.band;
        t.assert(r > 200 && g > 200 && b > 200, `white band pixel r=${r} g=${g} b=${b} (custom drawing preserved)`);
      }
    }
  }
  await t.screenshot().catch(() => {});
}
