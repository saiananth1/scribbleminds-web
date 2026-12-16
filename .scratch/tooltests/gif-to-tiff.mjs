import fs from 'node:fs';
import path from 'node:path';

// Minimal GIF89a encoder (websafe palette, same approach as gif-frames test)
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

function isTiff(buf) {
  if (!buf || buf.length < 8) return false;
  return (buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00) ||
         (buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a);
}

function tiffDimensions(buf) {
  if (!isTiff(buf)) return null;
  const le = buf[0] === 0x49;
  const u16 = (o) => le ? buf.readUInt16LE(o) : buf.readUInt16BE(o);
  const u32 = (o) => le ? buf.readUInt32LE(o) : buf.readUInt32BE(o);
  try {
    const ifdOffset = u32(4);
    if (ifdOffset + 2 > buf.length) return null;
    const count = u16(ifdOffset);
    let w = null, h = null;
    for (let i = 0; i < count; i++) {
      const e = ifdOffset + 2 + i * 12;
      if (e + 12 > buf.length) break;
      const tag = u16(e); const type = u16(e + 2); const cnt = u32(e + 4);
      let val = null;
      if (cnt >= 1) {
        if (type === 3) val = u16(e + 8);
        else if (type === 4) val = u32(e + 8);
        else if (type === 1) val = buf[e + 8];
      }
      if (tag === 256) w = val;
      if (tag === 257) h = val;
    }
    return (w != null && h != null) ? { w, h } : null;
  } catch { return null; }
}

async function pollForTiff(t, timeoutMs = 90000) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < timeoutMs) {
    const err = await t.errorText().catch(() => '');
    if (err) return { kind: 'error', error: err, state: last };
    last = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a[download]')];
      const dls = anchors.map((a) => ({
        download: a.getAttribute('download') || '',
        aria: a.getAttribute('aria-label') || '',
        text: (a.textContent || '').trim().slice(0, 200),
      })).filter((d) => d.download || d.aria);
      return {
        dls,
        hasTiff: dls.some((d) => /\.(tiff|tif)$/i.test(d.download) || /\.(tiff|tif)\b/i.test(d.aria) || /\.(tiff|tif)\b/i.test(d.text)),
        resultText: document.body ? document.body.innerText.slice(0, 5000) : '',
        outputText: (document.querySelector('[data-wb-output]')?.textContent || '').trim(),
      };
    }).catch(() => null);
    if (last && last.hasTiff) return { kind: 'output', state: last };
    await t.page.waitForTimeout(500);
  }
  return { kind: 'timeout', state: last };
}

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/convert gif to tiff/i.test(h), `heading is "Convert GIF to TIFF" (got: ${h})`);

  const controls = await t.page.evaluate(() => ({
    fileInputs: document.querySelectorAll('input[type="file"]').length,
    accept: document.querySelector('input[type="file"]')?.getAttribute('accept') || '',
    runText: document.querySelector('[data-run]')?.textContent?.trim() || '',
    hasWidth: !!document.querySelector('input[name="width"]'),
    hasHeight: !!document.querySelector('input[name="height"]'),
  })).catch(() => ({}));
  t.note(`controls=${JSON.stringify(controls)}`);
  t.assert(controls.fileInputs >= 1, 'GIF file picker present');
  t.assert(/gif/i.test(controls.accept || ''), `file input accepts gif: ${controls.accept}`);
  t.assert(/convert gif to tiff/i.test(controls.runText || ''), `primary Convert GIF to TIFF button present (got: ${controls.runText})`);
  t.assert(controls.hasWidth && controls.hasHeight, 'width/height fields present');

  // MY OWN realistic input: 96x64 animated GIF, first frame solid red (255,0,0), second green
  const W = 96, H = 64;
  const gif = encodeGif([solidFrame(W, H, [255, 0, 0]), solidFrame(W, H, [0, 204, 0])], W, H);
  t.assert(gif.subarray(0, 6).toString() === 'GIF89a', 'custom GIF header GIF89a');
  t.assert(gif.readUInt16LE(6) === 96 && gif.readUInt16LE(8) === 64, `custom GIF logical size 96x64 (got ${gif.readUInt16LE(6)}x${gif.readUInt16LE(8)})`);
  const fixName = 'gif-to-tiff-qa.gif';
  const fixPath = path.join(process.cwd(), '.scratch', 'fixtures', fixName);
  fs.mkdirSync(path.dirname(fixPath), { recursive: true });
  fs.writeFileSync(fixPath, gif);
  t.note(`custom gif bytes=${gif.length} path=${fixPath}`);

  await t.uploadFirst([fixPath]);
  // poll until page label reflects MY file (not sample/placeholder)
  let label = '';
  for (let i = 0; i < 30; i++) {
    label = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-file-label], [data-file-label]');
      return el ? (el.textContent || '') : document.body.innerText.slice(0, 2000);
    }).catch(() => '');
    if (/gif-to-tiff-qa\.gif/.test(label)) break;
    await t.page.waitForTimeout(300);
  }
  t.note(`file label after upload: ${label.slice(0, 300)}`);
  t.assert(/gif-to-tiff-qa\.gif/.test(label), 'uploaded custom GIF filename shown on page');

  // Custom action: resize to 48x32 (half of 96x64, same aspect)
  await t.fill('width', '48');
  await t.fill('height', '32');
  const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
  t.assert(wVal === '48' && hVal === '32', `custom resize entered (width=${wVal}, height=${hVal})`);

  await t.clickButton(/convert gif to tiff/i);

  const poll = await pollForTiff(t, 90000);
  t.note(`poll: ${poll.kind} error=${poll.error || ''} dls=${JSON.stringify(poll.state?.dls || [])} output=${(poll.state?.outputText || '').slice(0, 300)}`);
  if (poll.kind === 'error') { t.assert(false, `gif-to-tiff error: ${poll.error}`); return; }
  t.assert(poll.kind === 'output', 'conversion produced a .tiff download link');
  if (poll.kind !== 'output') return;

  const clicked = await t.clickDownloadLink(/download/i).catch(() => false);
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(1000);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  const tiffDl = dl.find((d) => /\.(tiff|tif)$/i.test(d.name || '')) || dl[dl.length - 1];
  if (!tiffDl) { t.assert(false, 'no TIFF download found'); return; }
  t.assert(tiffDl.bytes > 100, `download non-empty (${tiffDl.bytes} bytes, name=${tiffDl.name})`);
  t.assert(/\.(tiff|tif)$/i.test(tiffDl.name || ''), `download filename ends .tiff/.tif (got ${tiffDl.name})`);
  t.assert(/gif-to-tiff-qa/i.test(tiffDl.name || ''), `download filename derived from custom input stem (got ${tiffDl.name})`);

  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'gif-to-tiff', tiffDl.name);
  try {
    const buf = fs.readFileSync(dlPath);
    t.note(`tiff head bytes: ${[...buf.subarray(0, 4)].join(',')}`);
    t.assert(buf.length === tiffDl.bytes && buf.length > 100, 'downloaded file readable and non-empty');
    t.assert(isTiff(buf), 'download magic is TIFF (II*\\0 or MM\\0*)');
    const dims = tiffDimensions(buf);
    t.note(`tiff dimensions: ${JSON.stringify(dims)}`);
    t.assert(!!dims, 'TIFF IFD dimensions parseable');
    if (dims) t.assert(dims.w === 48 && dims.h === 32, `output resized to custom 48x32 (got ${dims.w}x${dims.h})`);
  } catch (e) {
    t.assert(false, `TIFF verification read failed: ${String(e).slice(0, 200)}`);
  }
}
