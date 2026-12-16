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

function jpegDimensions(buf) {
  if (!buf || buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let off = 2;
  while (off + 9 < buf.length) {
    if (buf[off] !== 0xff) { off++; continue; }
    const marker = buf[off + 1];
    if ((marker === 0xc0 || marker === 0xc1 || marker === 0xc2) && off + 9 < buf.length) {
      return { w: buf.readUInt16BE(off + 7), h: buf.readUInt16BE(off + 5) };
    }
    if (marker === 0xd9 || marker === 0xda) break;
    if (off + 3 >= buf.length) break;
    const len = buf.readUInt16BE(off + 2);
    if (len < 2) break;
    off += 2 + len;
  }
  return null;
}

export default async function run(t) {
  const W = 96, H = 64;
  // MY custom animated GIF: 3 frames red / green / blue. First displayed frame is red.
  const expectedFrames = [[255, 0, 0], [0, 204, 0], [0, 51, 255]];
  const gif = encodeGif(expectedFrames.map((c) => solidFrame(W, H, c)), W, H);
  const gifName = 'qa-gif-to-jpg-7741.gif';
  const gifPath = path.join(t.fixtures, gifName);
  fs.mkdirSync(path.dirname(gifPath), { recursive: true });
  fs.writeFileSync(gifPath, gif);
  t.assert(gif.subarray(0, 6).toString() === 'GIF89a', `custom input is genuine GIF89a (${gif.length} bytes)`);
  t.assert(gif.readUInt16LE(6) === W && gif.readUInt16LE(8) === H, `custom GIF header is 96x64 (got ${gif.readUInt16LE(6)}x${gif.readUInt16LE(8)})`);
  t.note(`custom gif ${gifPath} bytes=${gif.length}`);

  // (1) Open page like a customer, verify heading/controls
  await t.goto();
  await t.page.waitForTimeout(800);
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/convert gif to jpg/i.test(heading), `heading is "Convert GIF to JPG" (got: ${heading.trim()})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `GIF file picker present (count=${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`accept: ${accept}`);
  t.assert(/gif/i.test(accept || ''), `file input accepts GIF (${accept})`);

  const convertText = await t.page.locator('button[data-run]').first().textContent().catch(() => '');
  t.assert(/convert gif to jpg/i.test(convertText || ''), `primary "Convert GIF to JPG" button present (got: ${(convertText || '').trim()})`);

  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  const hasQuality = await t.page.locator('input[name="quality"]').count();
  t.assert(hasWidth > 0 && hasHeight > 0 && hasQuality > 0, `width/height/quality fields present (w=${hasWidth} h=${hasHeight} q=${hasQuality})`);

  const bodyBefore = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose GIF|GIF \(.gif\)|Source image/i.test(bodyBefore), 'upload instructions (Choose GIF / .gif) visible');

  // (2) PRIMARY real use case with MY OWN input + custom action (resize + quality, not just Try sample)
  await t.uploadFirst([gifPath]);
  await t.page.waitForTimeout(800);

  let shown = '';
  for (let i = 0; i < 20; i++) {
    shown = await t.page.evaluate((n) => {
      const label = document.querySelector('[data-wb-file-label]')?.textContent || '';
      const body = document.body.innerText || '';
      const fileInputName = document.querySelector('input[type="file"]')?.files?.[0]?.name || '';
      return label.includes(n) || body.includes(n) || fileInputName === n ? (label || body.slice(0, 200) || fileInputName) : '';
    }, gifName).catch(() => '');
    if (shown) break;
    await t.page.waitForTimeout(250);
  }
  t.note(`after-upload shown: ${String(shown).slice(0, 200)}`);
  t.assert(!!shown, `UI reflects MY custom upload ${gifName} (not sample placeholder)`);

  await t.fill('width', '48');
  await t.fill('height', '32');
  await t.fill('quality', '85');
  const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
  const qVal = await t.page.locator('input[name="quality"]').first().inputValue().catch(() => '');
  t.assert(wVal === '48' && hVal === '32' && qVal === '85', `custom options entered width=48 height=32 quality=85 (got ${wVal}x${hVal} q=${qVal})`);

  // (3) Run the tool the way a customer would
  await t.clickButton(/Convert GIF to JPG/i);
  t.note('clicked Convert GIF to JPG');

  // Poll until output reflects MY input: a blob download link named for my file, or error.
  let settledKind = 'timeout';
  let lastErr = '';
  let lastLink = null;
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    lastErr = await t.errorText().catch(() => '');
    if (lastErr) { settledKind = 'error'; break; }
    lastLink = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find((x) =>
        /download/i.test(x.textContent || '') &&
        ((x.hasAttribute('download') && x.getAttribute('download')) || (x.getAttribute('href') || '').startsWith('blob:')));
      return a ? { text: (a.textContent || '').trim(), download: a.getAttribute('download') || '', href: (a.getAttribute('href') || '').slice(0, 30) } : null;
    }).catch(() => null);
    // Require the link to be tied to conversion completing; if download attr names my stem, strongest signal.
    if (lastLink && /qa-gif-to-jpg-7741/i.test(lastLink.download || '')) { settledKind = 'output'; break; }
    if (lastLink && (lastLink.href.startsWith('blob:')) && Date.now() < deadline - 5000) {
      // Blob link could be placeholder preview; keep polling briefly for named link, but accept after a grace period below.
    }
    const out = await t.outputText().catch(() => '');
    if (lastLink && /ready to download|qa-gif-to-jpg-7741|\.jpg/i.test(out || '')) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  // Fallback accept: any blob download link present after polling grace (if named link never appears)
  if (settledKind === 'timeout' && lastLink) settledKind = 'output';
  t.note(`settled=${settledKind} err="${lastErr}" link=${JSON.stringify(lastLink)}`);
  t.assert(!lastErr, `no tool error after convert${lastErr ? ': ' + lastErr : ''}`);
  t.assert(settledKind === 'output', `conversion produced download result (settled=${settledKind})`);
  if (settledKind !== 'output') return;

  const outText = await t.outputText().catch(() => '');
  t.note(`outputText: ${String(outText).slice(0, 300)}`);

  // (4) Verify result semantically: download captured, JPEG magic, name, dimensions, first-frame colour
  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'Download link clicked');
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (!saved.length) return;

  const jpgDl = [...saved].reverse().find((d) => /\.jpe?g$/i.test(d.name || '')) || saved[saved.length - 1];
  t.assert(jpgDl.bytes > 100, `JPG download non-empty (${jpgDl.bytes} bytes, name=${jpgDl.name})`);
  t.assert(jpgDl.magic === 'jpeg', `download magic is jpeg (got ${jpgDl.magic}, name=${jpgDl.name})`);
  t.assert(jpgDl.name === 'qa-gif-to-jpg-7741.jpg', `download filename is qa-gif-to-jpg-7741.jpg (got ${jpgDl.name})`);

  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', t.slug, jpgDl.name);
  let buf;
  try {
    buf = fs.readFileSync(dlPath);
  } catch (e) {
    t.assert(false, `saved JPG readable at ${dlPath}: ${String(e).slice(0, 150)}`);
    return;
  }
  t.assert(buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff, `JPEG SOI ff d8 ff present (${buf.length} bytes)`);
  const dims = jpegDimensions(buf);
  t.note(`jpeg SOF dimensions: ${JSON.stringify(dims)}`);
  t.assert(!!dims, 'JPEG SOF dimensions parseable');
  if (dims) t.assert(dims.w === 48 && dims.h === 32, `output resized to custom 48x32 (got ${dims.w}x${dims.h}, source 96x64)`);

  const decoded = await t.page.evaluate(async (b64data) => {
    const bytes = Uint8Array.from(atob(b64data), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: 'image/jpeg' });
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(bmp, 0, 0);
    const centre = ctx.getImageData(Math.floor(bmp.width / 2), Math.floor(bmp.height / 2), 1, 1).data;
    const corner = ctx.getImageData(2, 2, 1, 1).data;
    return { w: bmp.width, h: bmp.height, centre: [centre[0], centre[1], centre[2]], corner: [corner[0], corner[1], corner[2]] };
  }, buf.toString('base64')).catch((e) => ({ error: String(e).slice(0, 300) }));
  t.note(`decoded JPEG: ${JSON.stringify(decoded)}`);
  t.assert(decoded && decoded.w === 48 && decoded.h === 32, `browser decodes output as 48x32 (got ${decoded?.w}x${decoded?.h})`);
  if (decoded && decoded.centre) {
    const [r, g, b] = decoded.centre;
    t.assert(r > 150 && r > g + 80 && r > b + 80, `centre pixel is first-frame RED rgb=${decoded.centre.join(',')} (proves animated GIF -> first frame, not green/blue/blank)`);
  }
  await t.screenshot().catch(() => {});
}
