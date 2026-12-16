import fs from 'node:fs';
import path from 'node:path';

// Minimal GIF89a encoder (same websafe-palette approach as the app's sample generator)
function encodeGif(frames, width, height, delayCs = 40) {
  const bytes = [];
  const str = (s) => { for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i)); };
  const u16 = (v) => bytes.push(v & 0xff, (v >> 8) & 0xff);
  str('GIF89a'); u16(width); u16(height); bytes.push(0xf7, 0, 0);
  for (let r = 0; r < 6; r++) for (let g = 0; g < 6; g++) for (let b = 0; b < 6; b++) bytes.push(r * 51, g * 51, b * 51);
  for (let i = 0; i < 40; i++) { const v = Math.round((i / 39) * 255); bytes.push(v, v, v); }
  bytes.push(0x21, 0xff, 11); str('NETSCAPE2.0'); bytes.push(3, 1, 0, 0, 0);
  const quantize = (r, g, b) => Math.round((r / 255) * 5) * 36 + Math.round((g / 255) * 5) * 6 + Math.round((b / 255) * 5);
  const encodeLzw = (indices) => {
    const minCode = 8, clearCode = 256, endCode = 257;
    let codeSize = 9, nextCode = endCode + 1;
    let dict = new Map();
    const reset = () => { dict = new Map(); codeSize = 9; nextCode = endCode + 1; };
    const out = []; let bitBuf = 0, bitCount = 0;
    const writeBits = (code, size) => { bitBuf |= code << bitCount; bitCount += size; while (bitCount >= 8) { out.push(bitBuf & 0xff); bitBuf >>= 8; bitCount -= 8; } };
    writeBits(clearCode, codeSize);
    let prefix = String(indices[0] ?? 0);
    for (let i = 1; i < indices.length; i++) {
      const k = String(indices[i]); const combined = `${prefix},${k}`;
      if (dict.has(combined)) prefix = combined;
      else {
        writeBits(prefix.includes(',') ? dict.get(prefix) : Number(prefix), codeSize);
        if (nextCode < 4096) { dict.set(combined, nextCode); nextCode++; if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++; }
        else { writeBits(clearCode, codeSize); reset(); }
        prefix = k;
      }
    }
    writeBits(prefix.includes(',') ? dict.get(prefix) : Number(prefix), codeSize);
    writeBits(endCode, codeSize);
    if (bitCount > 0) out.push(bitBuf & 0xff);
    return out;
  };
  for (const rgba of frames) {
    bytes.push(0x21, 0xf9, 4, 0); u16(delayCs); bytes.push(0, 0);
    bytes.push(0x2c); u16(0); u16(0); u16(width); u16(height); bytes.push(0, 8);
    const indices = new Uint8Array(width * height);
    for (let p = 0; p < indices.length; p++) indices[p] = quantize(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]);
    const lzw = encodeLzw(indices);
    for (let i = 0; i < lzw.length; i += 255) { const c = lzw.slice(i, i + 255); bytes.push(c.length, ...c); }
    bytes.push(0);
  }
  bytes.push(0x3b);
  return Buffer.from(bytes);
}

function solidFrame(w, h, [r, g, b]) {
  const a = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < a.length; i += 4) { a[i] = r; a[i + 1] = g; a[i + 2] = b; a[i + 3] = 255; }
  return a;
}

export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading=${heading}`);
  t.assert(/gif/i.test(heading), `heading mentions GIF: ${heading}`);

  const controls = await t.page.evaluate(() => ({
    fileInputs: document.querySelectorAll('input[type="file"]').length,
    accept: document.querySelector('input[type="file"]')?.getAttribute('accept') || '',
    runText: document.querySelector('[data-wb-run]')?.textContent?.trim() || '',
    sample: !!document.querySelector('[data-wb-sample]'),
    hasOutput: !!document.querySelector('[data-wb-output]'),
    bodyHasExtractor: /frame/i.test(document.body.innerText),
  }));
  t.note(`controls=${JSON.stringify(controls)}`);
  t.assert(controls.fileInputs >= 1, 'file input present');
  t.assert(/gif/i.test(controls.accept), `file input accepts gif: ${controls.accept}`);
  t.assert(/gif frames/i.test(controls.runText), `primary run button labelled GIF Frames: ${controls.runText}`);
  t.assert(controls.sample, 'Try sample button present');

  // MY custom animated GIF: 96x64, 3 frames, websafe pure colours
  const W = 96, H = 64;
  const expected = [[255, 0, 0], [0, 204, 0], [0, 51, 255]];
  const gif = encodeGif(expected.map((c) => solidFrame(W, H, c)), W, H);
  t.assert(gif.subarray(0, 6).toString().startsWith('GIF89a'), 'custom GIF header GIF89a');
  const fixPath = path.join(process.cwd(), '.scratch', 'fixtures', 'custom-anim.gif');
  fs.mkdirSync(path.dirname(fixPath), { recursive: true });
  fs.writeFileSync(fixPath, gif);
  t.note(`custom gif bytes=${gif.length} path=${fixPath}`);

  await t.uploadFirst([fixPath]);
  // poll file label reflects MY file (not sample placeholder)
  let label = '';
  for (let i = 0; i < 20; i++) {
    label = await t.page.evaluate(() => document.querySelector('[data-wb-file-label]')?.textContent || '').catch(() => '');
    if (/custom-anim\.gif/.test(label)) break;
    await t.page.waitForTimeout(250);
  }
  t.assert(/custom-anim\.gif/.test(label), `file label shows custom upload: ${label}`);

  await t.clickButton('GIF Frames');

  // Poll until output reflects MY 96x64 / 3-frame input (not placeholder/sample 64x48)
  let meta = '', err = '';
  for (let i = 0; i < 60; i++) {
    meta = await t.page.evaluate(() => {
      const m = document.querySelector('[data-wb-meta]');
      return m ? (m.textContent || '') : '';
    }).catch(() => '');
    err = await t.errorText().catch(() => '');
    if (/Extracted 3 of 3/.test(meta)) break;
    if (err) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`meta=${meta} err=${err}`);
  t.assert(!err, `no tool error (err=${err || 'none'})`);
  t.assert(/Extracted 3 of 3 frame\(s\)/.test(meta), `meta says Extracted 3 of 3: ${meta}`);
  t.assert(meta.includes('96×64'), `meta says 96×64 dimensions: ${meta}`);

  // Download links present for each frame
  const linkNames = await t.page.evaluate(() =>
    [...document.querySelectorAll('a[download]')].map((a) => a.download));
  t.note(`downloadLinks=${JSON.stringify(linkNames)}`);
  t.assert(linkNames.length === 3, `3 download links: ${linkNames.join(',')}`);
  t.assert(linkNames.includes('custom-anim-frame-01.png'), 'frame-01 filename from custom stem');
  t.assert(linkNames.includes('custom-anim-frame-02.png'), 'frame-02 filename');
  t.assert(linkNames.includes('custom-anim-frame-03.png'), 'frame-03 filename');

  // Preview images: count + natural size
  let imgInfo = [];
  for (let i = 0; i < 20; i++) {
    imgInfo = await t.page.evaluate(() =>
      [...document.querySelectorAll('[data-wb-output] img')].map((im) => ({ w: im.naturalWidth, h: im.naturalHeight, complete: im.complete })));
    if (imgInfo.length === 3 && imgInfo.every((x) => x.complete && x.w === W && x.h === H)) break;
    await t.page.waitForTimeout(300);
  }
  t.note(`previews=${JSON.stringify(imgInfo)}`);
  t.assert(imgInfo.length === 3, `3 preview images: ${imgInfo.length}`);
  t.assert(imgInfo.every((x) => x.w === W && x.h === H), `previews are 96x64: ${JSON.stringify(imgInfo)}`);

  // Pixel colours of each extracted frame (centre pixel)
  const pixels = await t.page.evaluate(async ([W, H]) => {
    const imgs = [...document.querySelectorAll('[data-wb-output] img')];
    const out = [];
    for (const im of imgs) {
      await im.decode().catch(() => {});
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const ctx = c.getContext('2d'); ctx.drawImage(im, 0, 0);
      const d = ctx.getImageData(48, 32, 1, 1).data;
      out.push([d[0], d[1], d[2], d[3]]);
    }
    return out;
  }, [W, H]).catch((e) => { t.note(`pixel eval failed ${e}`); return []; });
  t.note(`pixels=${JSON.stringify(pixels)} expected=${JSON.stringify(expected)}`);
  const close = (a, b) => Math.abs(a[0] - b[0]) <= 2 && Math.abs(a[1] - b[1]) <= 2 && Math.abs(a[2] - b[2]) <= 2;
  t.assert(pixels.length === 3 && expected.every((exp, i) => close(pixels[i], exp)),
    `frame centre pixels match custom colours: ${JSON.stringify(pixels)}`);

  // Download all three frame PNGs via the links
  const dlCount = await t.page.locator('a[download]').count();
  for (let i = 0; i < dlCount; i++) {
    await t.page.locator('a[download]').nth(i).click().catch(() => {});
    await t.page.waitForTimeout(500);
  }
  const saved = await t.saveDownloads();
  t.note(`saved=${JSON.stringify(saved)}`);
  t.assert(saved.length === 3, `3 downloads captured: ${saved.length}`);
  t.assert(saved.every((d) => d.bytes > 0), `all downloads non-empty: ${JSON.stringify(saved)}`);
  t.assert(saved.every((d) => d.magic === 'png'), `all downloads PNG magic: ${JSON.stringify(saved.map((d) => d.magic))}`);
  t.assert(saved.some((d) => d.name === 'custom-anim-frame-01.png'), 'downloaded frame-01 file present');
  t.assert(saved.some((d) => d.name === 'custom-anim-frame-03.png'), 'downloaded frame-03 file present');
}
