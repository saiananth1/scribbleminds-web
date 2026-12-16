import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// CRC32 for PNG chunks
function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; }
    crc32.table = table;
  }
  let crc = 0xffffffff;
  for (const b of buf) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4); crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

export default async function run(t) {
  // --- Generate a REAL custom PNG (distinct dims/colours/alpha) ---
  // 342x228 RGBA. Blue gradient, white band mid-left, amber circle bottom-right,
  // fully transparent 48x48 square top-right.
  const W = 342, H = 228;
  const rawParts = [];
  for (let y = 0; y < H; y++) {
    const row = Buffer.alloc(1 + W * 4);
    row[0] = 0; // filter none
    for (let x = 0; x < W; x++) {
      let r = Math.round((x / W) * 255);
      let g = Math.round((y / H) * 170);
      let b = 210;
      let a = 255;
      if (y > 92 && y < 128 && x > 24 && x < 210) { r = 255; g = 255; b = 255; }
      const dx = x - 278, dy = y - 172;
      if (dx * dx + dy * dy < 32 * 32) { r = 245; g = 158; b = 11; }
      if (x >= W - 48 && y < 48) { r = 0; g = 0; b = 0; a = 0; }
      const off = 1 + x * 4;
      row[off] = r; row[off + 1] = g; row[off + 2] = b; row[off + 3] = a;
    }
    rawParts.push(row);
  }
  const raw = Buffer.concat(rawParts);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  const pngName = 'custom-png-to-webp-qa7741.png';
  const pngPath = path.join(t.fixtures, pngName);
  fs.writeFileSync(pngPath, png);
  const pngMagic = png.subarray(0, 8).toString('hex');
  t.assert(pngMagic === '89504e470d0a1a0a' && png.length > 1000, `generated real PNG ${W}x${H} RGBA, ${png.length} bytes magic=${pngMagic} at ${pngPath}`);
  t.note(`PNG ${W}x${H} bytes=${png.length}`);

  // --- (1) Open page, verify heading/controls ---
  await t.goto();
  await t.page.waitForTimeout(800);
  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/PNG\s+to\s+WebP/i.test(heading || ''), `heading is PNG to WebP: "${heading}"`);

  const controls = await t.page.evaluate(() => {
    const inputs = [...document.querySelectorAll('input')].map((i) => ({
      type: i.type, name: i.getAttribute('name') || '', id: i.id || '',
      accept: i.getAttribute('accept') || '',
    }));
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    const body = document.body.innerText || '';
    return {
      inputs, btns,
      hasPngHint: /PNG \(\.png\)/.test(body),
      hasWebPQuality: /WebP quality/.test(document.body.textContent || ''),
      hasDownloadText: /Download/.test(body),
    };
  }).catch((e) => ({ error: String(e) }));
  t.note(`controls: ${JSON.stringify(controls).slice(0, 1500)}`);
  t.assert((controls.inputs || []).some((i) => i.type === 'file' && /\.png/i.test(i.accept || '')), 'PNG file upload input present');
  t.assert(!!controls.hasPngHint, 'page shows PNG (.png) source hint');
  t.assert((controls.inputs || []).some((i) => i.name === 'width'), 'Width (px) field present (name=width)');
  t.assert((controls.inputs || []).some((i) => i.name === 'height'), 'Height (px) field present (name=height)');
  t.assert((controls.inputs || []).some((i) => i.name === 'quality'), 'WebP quality field present (name=quality)');
  t.assert(!!controls.hasWebPQuality, 'page shows WebP quality label/hint');
  t.assert((controls.btns || []).some((b) => /convert png to webp/i.test(b)), 'Convert PNG to WebP button present');

  // --- (2) Upload MY custom PNG (primary real use case, not Try sample) ---
  await t.uploadFirst([pngPath]);
  await t.page.waitForTimeout(800);

  let recognized = false;
  for (let i = 0; i < 20; i++) {
    const state = await t.page.evaluate((name) => {
      const txt = document.body.innerText || '';
      const btn = [...document.querySelectorAll('button')].find((b) => /convert png to webp/i.test(b.textContent || ''));
      return { hasName: txt.includes(name), btnDisabled: btn ? btn.disabled : null };
    }, pngName).catch(() => null);
    t.note(`after-upload poll ${i}: ${JSON.stringify(state)}`);
    if (state && state.hasName) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognized, 'uploaded custom PNG filename is shown/recognized');

  // Custom option: WebP quality 82 (non-default blank/lossless) — proves settings path.
  // Width/height left blank so original 342x228 must be preserved.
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
    const btn = t.page.getByRole('button', { name: /convert png to webp/i }).first();
    await btn.waitFor({ state: 'visible', timeout: 10000 });
    for (let i = 0; i < 20; i++) { if (await btn.isEnabled().catch(() => false)) break; await t.page.waitForTimeout(400); }
    await btn.click({ timeout: 5000 });
    clicked = true;
  } catch (e) {
    t.note(`primary click via getByRole failed: ${String(e).slice(0, 300)}`);
    try { await t.clickButton(/Convert PNG to WebP/i); clicked = true; } catch (e2) { t.note(`clickButton fallback failed: ${String(e2).slice(0, 200)}`); }
  }
  t.note(`primary Convert PNG to WebP clicked: ${clicked}`);
  t.assert(clicked, 'clicked primary Convert PNG to WebP button');

  // Poll until output reflects OUR custom file (avoid waitSettled placeholder false-positive)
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
        mentionsCustom: /custom-png-to-webp/i.test(txt),
      };
    }).catch(() => null);
    if (err) { settled = { kind: 'error', error: err, out, info }; break; }
    if (info && info.dl && (info.dl.href.startsWith('blob:') || info.dl.download) && info.mentionsWebp) { settled = { kind: 'output', out, info }; break; }
    if (t.downloads && t.downloads.length) { settled = { kind: 'output', out, info }; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled: ${JSON.stringify(settled)}`);
  t.assert(settled && settled.kind === 'output', `produced output for custom PNG (kind=${settled && settled.kind})`);
  if (settled && settled.kind === 'error') { t.assert(false, `tool error: ${settled.error}`); return; }
  t.note(`outputText: ${((settled && settled.out) || '').slice(0, 400)}`);

  // --- (4) Capture download + semantic verification ---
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
    const entry = saved.find((d) => /\.webp$/i.test(d.name)) || saved[0];
    const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'png-to-webp');
    const fpath = path.join(dlDir, entry.name);
    t.assert(fs.existsSync(fpath), `downloaded file readable at ${fpath}`);
    if (fs.existsSync(fpath)) {
      const buf = fs.readFileSync(fpath);
      const riff = buf.length >= 12 ? buf.subarray(0, 4).toString() : '';
      const webpTag = buf.length >= 12 ? buf.subarray(8, 12).toString() : '';
      t.note(`webp header: RIFF="${riff}" tag="${webpTag}" bytes=${buf.length} hex=${buf.subarray(0, 20).toString('hex')}`);
      t.assert(riff === 'RIFF' && webpTag === 'WEBP', `WebP RIFF/WEBP magic present (got "${riff}"/"${webpTag}")`);
      t.assert(buf.length > 400, `WebP download >400 bytes (got ${buf.length})`);

      // Decode and verify dimensions + colours/alpha match OUR custom PNG (not sample/default)
      const dims = await t.page.evaluate(async (b64data) => {
        const bytes = Uint8Array.from(atob(b64data), (c) => c.charCodeAt(0));
        const blob = new Blob([bytes], { type: 'image/webp' });
        const bmpImg = await createImageBitmap(blob);
        const c = document.createElement('canvas');
        c.width = bmpImg.width; c.height = bmpImg.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(bmpImg, 0, 0);
        const px = (x, y) => { const d = ctx.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2], d[3]]; };
        return {
          w: bmpImg.width, h: bmpImg.height,
          tl: px(8, 8), band: px(100, 110), circ: px(278, 172), transp: px(320, 12),
        };
      }, buf.toString('base64')).catch((e) => ({ error: String(e).slice(0, 300) }));
      t.note(`decoded WebP: ${JSON.stringify(dims)}`);
      t.assert(dims && dims.w === W && dims.h === H, `output dimensions ${dims?.w}x${dims?.h} match custom PNG ${W}x${H}`);
      if (dims && dims.tl) {
        const [r, g, b, a] = dims.tl;
        t.assert(b > 140 && b > r + 40 && a > 200, `top-left pixel blue-ish opaque r=${r} g=${g} b=${b} a=${a}`);
      }
      if (dims && dims.circ) {
        const [r, g, b] = dims.circ;
        t.assert(r > 180 && g > 90 && g < 220 && b < 90, `amber circle pixel r=${r} g=${g} b=${b} (custom drawing preserved)`);
      }
      if (dims && dims.band) {
        const [r, g, b] = dims.band;
        t.assert(r > 200 && g > 200 && b > 200, `white band pixel r=${r} g=${g} b=${b} (custom drawing preserved)`);
      }
      if (dims && dims.transp) {
        const a = dims.transp[3];
        t.assert(a < 20, `transparent top-right pixel alpha=${a} (PNG alpha preserved in WebP)`);
      }
    }
  }
  await t.screenshot().catch(() => {});
}
