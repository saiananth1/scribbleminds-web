import fs from 'node:fs';
import path from 'node:path';

function webpDimensions(buf) {
  if (!buf || buf.length < 20) return null;
  if (buf.subarray(0, 4).toString() !== 'RIFF' || buf.subarray(8, 12).toString() !== 'WEBP') return null;
  let off = 12;
  while (off + 8 <= buf.length) {
    const type = buf.subarray(off, off + 4).toString();
    const size = buf.readUInt32LE(off + 4);
    const dataOff = off + 8;
    if (type === 'VP8X' && size >= 10 && dataOff + 10 <= buf.length) {
      const w = 1 + (buf[dataOff + 4] | (buf[dataOff + 5] << 8) | (buf[dataOff + 6] << 16));
      const h = 1 + (buf[dataOff + 7] | (buf[dataOff + 8] << 8) | (buf[dataOff + 9] << 16));
      return { w, h, chunk: type };
    }
    if (type === 'VP8 ' && size >= 10 && dataOff + 10 <= buf.length) {
      // lossy: 3-byte frame tag, 3-byte start code 9d 01 2a, then 14-bit dims at +3/+5 within frame data after +? frame data starts at dataOff
      const p = dataOff + 3;
      if (buf[p] === 0x9d && buf[p + 1] === 0x01 && buf[p + 2] === 0x2a) {
        const w = buf.readUInt16LE(p + 3) & 0x3fff;
        const h = buf.readUInt16LE(p + 5) & 0x3fff;
        return { w, h, chunk: type };
      }
    }
    if (type === 'VP8L' && size >= 5 && dataOff + 5 <= buf.length) {
      // signature 0x2f, then 14-bit (w-1), 14-bit (h-1) little-endian bit packing
      const v = buf.readUInt32LE(dataOff + 1);
      const w = (v & 0x3fff) + 1;
      const h = ((v >> 14) & 0x3fff) + 1;
      return { w, h, chunk: type };
    }
    off = dataOff + size + (size % 2);
  }
  return null;
}

export default async function run(t) {
  // Real customer input: genuine Bayer-mosaic DNG fixture from repo tests
  // tests/fixtures/image-tools/bayer.dng (96x64, 16-bit, DNGVersion tag 50706).
  // Not Try sample (which generates no DNG file for this slug) and not a renamed PNG/JPG.
  const dngPath = path.join(process.cwd(), 'tests', 'fixtures', 'image-tools', 'bayer.dng');
  let srcBytes = 0;
  let srcInfo = '';
  try {
    srcBytes = fs.statSync(dngPath).size;
    const buf = fs.readFileSync(dngPath);
    const le = buf.subarray(0, 2).toString('latin1') === 'II';
    const ifdOff = le ? buf.readUInt32LE(4) : buf.readUInt32BE(4);
    const cnt = le ? buf.readUInt16LE(ifdOff) : buf.readUInt16BE(ifdOff);
    let hasDngVersion = false;
    let width = 0, height = 0;
    for (let i = 0; i < cnt; i++) {
      const e = ifdOff + 2 + i * 12;
      const tag = le ? buf.readUInt16LE(e) : buf.readUInt16BE(e);
      const val = le ? buf.readUInt32LE(e + 8) : buf.readUInt32BE(e + 8);
      if (tag === 50706) hasDngVersion = true;
      if (tag === 256) width = val;
      if (tag === 257) height = val;
    }
    srcInfo = `II=${le} IFDoff=${ifdOff} entries=${cnt} DNGVersion=${hasDngVersion} ${width}x${height}`;
  } catch (e) {
    t.note(`stat dng failed: ${String(e).slice(0, 200)}`);
  }
  t.note(`dng bytes=${srcBytes} ${srcInfo}`);
  t.assert(srcBytes > 10000, `real DNG fixture on disk (${srcBytes} bytes)`);
  t.assert(/DNGVersion=true 96x64/.test(srcInfo), `DNG IFD has DNGVersion tag and 96x64 size (${srcInfo})`);

  // (1) Open page, verify heading/controls like a customer
  await t.goto();
  await t.page.waitForTimeout(1000);
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/convert dng to webp/i.test(heading), `heading is "Convert DNG to WebP" (got: ${heading.trim()})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'DNG file picker present');
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`file accept: ${accept}`);
  t.assert(/\.dng|dng/i.test(accept || ''), `file input accepts .dng (${accept})`);

  const convertText = await t.page.locator('button[data-run]').first().textContent().catch(() => '');
  t.assert(/convert dng to webp/i.test(convertText || ''), `primary "Convert DNG to WebP" button present (got: ${(convertText || '').trim()})`);

  const hasQuality = await t.page.locator('input[name="quality"]').count();
  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  t.assert(hasWidth > 0 && hasHeight > 0 && hasQuality > 0, `size/quality fields present (w=${hasWidth} h=${hasHeight} q=${hasQuality})`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose DNG|DNG \(.dng\)|Bayer/i.test(bodyText), 'upload instructions (Choose DNG / .dng / Bayer) visible on page');

  // (2) PRIMARY real use case with OWN input + custom action:
  // upload bayer.dng (NOT Try sample), customise resize 48x32 and quality 80.
  await t.uploadFirst([dngPath]);
  await t.page.waitForTimeout(1200);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  const shown = /bayer\.dng/i.test(afterUpload);
  t.note(`uploaded filename shown in UI: ${shown}`);
  t.assert(shown, 'UI shows uploaded bayer.dng filename');

  await t.fill('width', '48');
  await t.fill('height', '32');
  await t.fill('quality', '80');
  const qVal = await t.page.locator('input[name="quality"]').inputValue().catch(() => '');
  const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
  t.assert(wVal === '48' && hVal === '32' && qVal === '80', `custom options entered (width=${wVal}, height=${hVal}, quality=${qVal})`);

  // (3) Run the tool the way a customer would
  await t.clickButton(/convert dng to webp/i);

  // Poll until output reflects MY custom input (download link), avoiding
  // waitSettled() false-positive on placeholder/default output.
  let hasDownloadLink = false;
  let lastErr = '';
  let lastStatus = '';
  const started = Date.now();
  const TIMEOUT = 180000;
  while (Date.now() - started < TIMEOUT) {
    lastErr = await t.errorText().catch(() => '');
    if (lastErr) break;
    const st = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim().slice(0, 400) : '';
    }).catch(() => '');
    lastStatus = st;
    hasDownloadLink = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') &&
        ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    if (hasDownloadLink && Date.now() - started > 3000) break;
    if (hasDownloadLink && /bayer|ready|download|\.webp/i.test(lastStatus || '')) break;
    await t.page.waitForTimeout(1000);
  }
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  t.note(`poll done after ${elapsed}s hasDownloadLink=${hasDownloadLink} err="${lastErr}" status="${lastStatus.slice(0, 300)}"`);
  t.assert(!lastErr, `no tool error after convert${lastErr ? `: ${lastErr}` : ''}`);
  t.assert(hasDownloadLink, 'download result link appeared after conversion');
  if (lastErr || !hasDownloadLink) {
    await t.screenshot().catch(() => {});
    return;
  }

  // (4) Download and verify semantically
  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(1000);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (!dl.length) return;
  const d = dl[0];
  t.assert(d.bytes > 100, `download non-empty (${d.bytes} bytes)`);
  t.assert(d.magic === 'webp', `download magic is webp (got ${d.magic}, name=${d.name})`);
  t.assert(d.name === 'bayer.webp', `download filename is bayer.webp (got ${d.name})`);

  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'dng-to-webp', d.name);
  let buf = Buffer.alloc(0);
  try { buf = fs.readFileSync(dlPath); } catch (e) { t.note(`read dl failed: ${String(e).slice(0, 200)}`); }
  t.assert(buf.length >= 12 && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP',
    `RIFF/WEBP header present (${buf.length} bytes)`);

  const dims = webpDimensions(buf);
  t.note(`webp header dimensions: ${JSON.stringify(dims)}`);
  t.assert(!!dims, 'WebP chunk dimensions parseable');
  if (dims) t.assert(dims.w === 48 && dims.h === 32, `output resized to custom 48x32 (got ${dims.w}x${dims.h} via ${dims.chunk}, source was 96x64)`);

  // Semantic pixel check: at 0.5x resize, repo spec's red-dominant (8,12) in the
  // 96x64 original maps to (4,6). Decode in-browser to prove a genuinely
  // demosaiced photo, not blank/black.
  const decoded = await t.page.evaluate(async (b64data) => {
    const bytes = Uint8Array.from(atob(b64data), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: 'image/webp' });
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(bmp, 0, 0);
    const img = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
    const px = (x, y) => { const o = (y * bmp.width + x) * 4; return [img[o], img[o+1], img[o+2], img[o+3]]; };
    let rMin = 255, rMax = 0, nonGrey = 0, n = 0;
    for (let i = 0; i < img.length; i += 4) {
      const r = img[i], g = img[i+1], b = img[i+2];
      if (r < rMin) rMin = r;
      if (r > rMax) rMax = r;
      n++;
      if (!(r === g && g === b)) nonGrey++;
    }
    return { w: bmp.width, h: bmp.height, at46: px(4, 6), at00: px(0, 0), rMin, rMax, nonGreyFrac: n ? nonGrey / n : 0 };
  }, buf.toString('base64')).catch((e) => ({ error: String(e).slice(0, 300) }));
  t.note(`decoded WebP: ${JSON.stringify(decoded)}`);
  t.assert(decoded && decoded.w === 48 && decoded.h === 32, `browser decodes output as ${decoded?.w}x${decoded?.h} (expected custom 48x32)`);
  if (decoded && decoded.at46) {
    const [r, g, b] = decoded.at46;
    t.assert(r > g + 20 && r > b + 20, `red-dominant pixel at (4,6) from demosaiced Bayer: rgb=${decoded.at46.join(',')} (r > g+20 and r > b+20)`);
    t.assert(decoded.rMax - decoded.rMin > 30, `real tonal range: min=${decoded.rMin} max=${decoded.rMax} (not blank/flat)`);
    t.assert(decoded.nonGreyFrac > 0.2, `colour (non-grey) fraction ${(decoded.nonGreyFrac * 100).toFixed(0)}% > 20% — genuinely demosaiced`);
  }
  await t.screenshot().catch(() => {});
}
