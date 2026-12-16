import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const heading = ((await t.heading()) || '').trim();
  t.assert(/convert tiff to gif/i.test(heading), `heading is Convert TIFF to GIF: ${heading}`);
  t.note(`heading: ${heading}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.assert(/tiff/i.test(accept || ''), `file input accepts TIFF: ${accept}`);
  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/choose tiff|drag.*files here/i.test(body0), 'dropzone Choose TIFF text present');
  t.note(`accept=${accept}`);

  // Generate a genuine custom 8-bit RGB TIFF in-page: 320x200 gradient, text QA, amber circle.
  // Little-endian, uncompressed (Compression=1), Photometric=2 (RGB), BitsPerSample=8,8,8.
  const b64 = await t.page.evaluate(async () => {
    const w = 320, h = 200;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#2251ff'); grad.addColorStop(1, '#00a9f4');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ff00aa'; ctx.fillRect(0, h - 36, w, 36);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 34px sans-serif';
    ctx.fillText('TIFF QA 7741', 28, 92);
    ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(w - 52, h - 72, 26, 0, Math.PI * 2); ctx.fill();
    const data = ctx.getImageData(0, 0, w, h).data;

    const entries = 9;
    const ifdOffset = 8;
    const ifdSize = 2 + entries * 12 + 4; // 114
    const bitsOffset = ifdOffset + ifdSize; // 122
    const pixelOffset = 128; // bits array 122..127, pixels aligned at 128
    const pixelBytes = w * h * 3;
    const fileSize = pixelOffset + pixelBytes;
    const buf = new Uint8Array(fileSize);
    const view = new DataView(buf.buffer);
    buf[0] = 0x49; buf[1] = 0x49; // II
    view.setUint16(2, 42, true);
    view.setUint32(4, ifdOffset, true);
    view.setUint16(ifdOffset, entries, true);
    const setEntry = (i, tag, type, count, value) => {
      const o = ifdOffset + 2 + i * 12;
      view.setUint16(o, tag, true);
      view.setUint16(o + 2, type, true);
      view.setUint32(o + 4, count, true);
      view.setUint32(o + 8, value, true);
    };
    // SHORT=3, LONG=4 ; entries sorted by tag
    setEntry(0, 256, 4, 1, w); // ImageWidth LONG
    setEntry(1, 257, 4, 1, h); // ImageLength LONG
    setEntry(2, 258, 3, 3, bitsOffset); // BitsPerSample SHORT x3 -> offset
    setEntry(3, 259, 3, 1, 1); // Compression = 1 (none), value in low 2 bytes
    setEntry(4, 262, 3, 1, 2); // Photometric = 2 (RGB)
    setEntry(5, 273, 4, 1, pixelOffset); // StripOffsets LONG
    setEntry(6, 277, 3, 1, 3); // SamplesPerPixel = 3
    setEntry(7, 278, 4, 1, h); // RowsPerStrip LONG
    setEntry(8, 279, 4, 1, pixelBytes); // StripByteCounts LONG
    view.setUint32(ifdOffset + 2 + entries * 12, 0, true); // next IFD = none
    view.setUint16(bitsOffset, 8, true);
    view.setUint16(bitsOffset + 2, 8, true);
    view.setUint16(bitsOffset + 4, 8, true);
    let off = pixelOffset;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        buf[off++] = data[i];
        buf[off++] = data[i + 1];
        buf[off++] = data[i + 2];
      }
    }
    let bin = '';
    const CH = 0x8000;
    for (let i = 0; i < buf.length; i += CH) bin += String.fromCharCode.apply(null, buf.subarray(i, i + CH));
    return btoa(bin);
  });
  t.assert(!!b64 && b64.length > 1000, `generated custom TIFF base64 length=${(b64 || '').length}`);

  const tifName = 'custom-tiff-to-gif-qa7741.tiff';
  const tifPath = path.join(t.fixtures, tifName);
  fs.writeFileSync(tifPath, Buffer.from(b64, 'base64'));
  const tifBuf = fs.readFileSync(tifPath);
  t.assert(tifBuf[0] === 0x49 && tifBuf[1] === 0x49 && tifBuf.readUInt16LE(2) === 42, `custom input has TIFF II* magic (bytes=${tifBuf.length})`);
  // IFD at 8: entry0 value at 8+2+8=18 (width), entry1 at 30 (height), entry4 photometric low16 at 8+2+4*12+8=66
  t.assert(tifBuf.readUInt32LE(18) === 320 && tifBuf.readUInt32LE(30) === 200, `custom TIFF IFD is 320x200 (${tifBuf.readUInt32LE(18)}x${tifBuf.readUInt32LE(30)})`);
  t.assert(tifBuf.readUInt16LE(66) === 2, `custom TIFF photometric=2 RGB (got ${tifBuf.readUInt16LE(66)})`);
  t.assert(tifBuf.length === 128 + 320 * 200 * 3, `custom TIFF length matches header+RGB pixels (got ${tifBuf.length})`);
  t.note(`wrote custom TIFF ${tifPath} bytes=${tifBuf.length}`);

  await t.uploadFirst([tifPath]);
  await t.page.waitForTimeout(1000);
  const uploadedName = await t.page.evaluate(() => {
    const el = document.querySelector('input[type="file"]');
    return el && el.files && el.files[0] ? el.files[0].name : '';
  }).catch(() => '');
  const bodyHasName = await t.page.evaluate((n) => (document.body.innerText || '').includes(n), tifName).catch(() => false);
  t.assert(uploadedName === tifName || bodyHasName, `upload reflected custom TIFF (input=${uploadedName}, bodyHasName=${bodyHasName})`);

  // Custom customer action: resize to exactly half 160x100
  let expectedW = 320, expectedH = 200;
  const hasWidth = await t.page.locator('input[name="width"]').count().catch(() => 0);
  const hasHeight = await t.page.locator('input[name="height"]').count().catch(() => 0);
  t.note(`width/height fields w=${hasWidth} h=${hasHeight}`);
  t.assert(hasWidth > 0 && hasHeight > 0, `width and height fields present`);
  if (hasWidth > 0 && hasHeight > 0) {
    await t.fill('width', '160');
    await t.fill('height', '100');
    const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
    const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
    t.assert(wVal === '160' && hVal === '100', `custom resize fields set to 160x100 (${wVal}x${hVal})`);
    if (wVal === '160' && hVal === '100') { expectedW = 160; expectedH = 100; }
  }

  const convertCount = await t.page.getByRole('button', { name: /convert tiff to gif/i }).count();
  t.assert(convertCount > 0, `Convert TIFF to GIF button present after upload (count=${convertCount})`);

  await t.clickButton(/convert tiff to gif/i);
  t.note('clicked Convert TIFF to GIF');

  // Poll until download link reflects OUR custom input (avoid placeholder false-positive)
  const expectedGifBase = 'custom-tiff-to-gif-qa7741';
  let settledKind = 'timeout';
  let lastError = '';
  let dlInfo = null;
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    lastError = await t.errorText().catch(() => '');
    if (lastError) { settledKind = 'error'; break; }
    dlInfo = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || '') && ((x).hasAttribute('download') || (x.getAttribute('href') || '').startsWith('blob:')));
      return a ? { text: (a.textContent || '').trim(), download: a.getAttribute('download') || '' } : null;
    }).catch(() => null);
    if (dlInfo && (/\.gif/i.test(dlInfo.text) || /\.gif/i.test(dlInfo.download))) {
      settledKind = 'output';
      if (dlInfo.text.includes(expectedGifBase) || dlInfo.download.includes(expectedGifBase)) break;
      const bodyNow = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
      if (bodyNow.includes(expectedGifBase)) break;
      await t.page.waitForTimeout(1000);
      break;
    }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled=${settledKind} error=${lastError} dl=${JSON.stringify(dlInfo)} expected=${expectedW}x${expectedH}`);
  t.assert(!lastError, `no tool error${lastError ? ': ' + lastError : ''}`);
  t.assert(settledKind === 'output', `download link appeared for custom GIF (settled=${settledKind})`);

  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body-after snippet: ${bodyAfter.slice(0, 800).replace(/\s+/g, ' ')}`);

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'clicked Download link');
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured via clickDownloadLink+saveDownloads (count=${saved.length})`);
  t.assert(saved.length > 0 && saved.every((d) => d.bytes > 0), `download(s) non-empty ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0 && saved.some((d) => d.magic === 'gif'), `download magic is gif ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0 && /\.gif$/i.test(saved[0].name), `download filename ends .gif: ${saved[0] && saved[0].name}`);
  t.assert(saved.length > 0 && saved[0].name.includes(expectedGifBase), `download filename derived from custom input ${expectedGifBase}.gif: ${saved[0] && saved[0].name}`);

  if (saved.length > 0) {
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'tiff-to-gif', saved[0].name);
    t.assert(fs.existsSync(dest), `saved GIF exists on disk: ${dest}`);
    if (fs.existsSync(dest)) {
      const gif = fs.readFileSync(dest);
      const header = gif.subarray(0, 6).toString();
      t.assert(header.startsWith('GIF8'), `GIF header GIF8 (${header}, bytes=${gif.length})`);
      const gw = gif.readUInt16LE(6), gh = gif.readUInt16LE(8);
      t.assert(gw === expectedW && gh === expectedH, `GIF dimensions are expected ${expectedW}x${expectedH} (got ${gw}x${gh})`);
      t.note(`gif header=${header} dims=${gw}x${gh} bytes=${gif.length} file=${saved[0].name}`);
    }
  }
}
