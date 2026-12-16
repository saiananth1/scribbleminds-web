import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.assert(/TGA\s+to\s+GIF/i.test(heading), `heading is TGA to GIF: ${heading.trim()}`);
  t.note(`heading: ${heading.trim()}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.assert(/tga/i.test(accept || ''), `file input accepts TGA: ${accept}`);
  t.note(`accept=${accept}`);

  // Generate a genuine custom TGA in-page: draw 320x200, encode uncompressed 32-bit true-color TGA (BGRA, top-origin descriptor 0x20).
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
    ctx.fillText('TGA QA 7741', 28, 92);
    ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(w - 52, h - 72, 26, 0, Math.PI * 2); ctx.fill();
    const data = ctx.getImageData(0, 0, w, h).data;
    const headerSize = 18;
    const fileSize = headerSize + w * h * 4;
    const buf = new Uint8Array(fileSize);
    const view = new DataView(buf.buffer);
    buf[0] = 0;            // id length
    buf[1] = 0;            // color map type: none
    buf[2] = 2;            // image type: uncompressed true-color
    view.setUint16(3, 0, true);  // color map origin
    view.setUint16(5, 0, true);  // color map length
    buf[7] = 0;            // color map depth
    view.setUint16(8, 0, true);  // x origin
    view.setUint16(10, 0, true); // y origin
    view.setUint16(12, w, true);
    view.setUint16(14, h, true);
    buf[16] = 32;          // pixel depth
    buf[17] = 0x20;        // top-origin (matches tests/fixtures/image-tools/red-and-transparent.tga)
    let offset = headerSize;
    // top-to-bottom rows for descriptor 0x20
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        buf[offset++] = data[i + 2]; // B
        buf[offset++] = data[i + 1]; // G
        buf[offset++] = data[i];     // R
        buf[offset++] = 255;         // A opaque
      }
    }
    let bin = '';
    const CH = 0x8000;
    for (let i = 0; i < buf.length; i += CH) bin += String.fromCharCode.apply(null, buf.subarray(i, i + CH));
    return btoa(bin);
  });
  t.assert(!!b64 && b64.length > 100, `generated TGA base64 length=${(b64 || '').length}`);

  const tgaName = 'custom-tga-to-gif-qa7741.tga';
  const tgaPath = path.join(t.fixtures, tgaName);
  fs.writeFileSync(tgaPath, Buffer.from(b64, 'base64'));
  const tgaBuf = fs.readFileSync(tgaPath);
  t.assert(tgaBuf.length === 18 + 320 * 200 * 4, `custom TGA bytes=${tgaBuf.length} expected ${18 + 320 * 200 * 4}`);
  t.assert(tgaBuf[1] === 0 && tgaBuf[2] === 2, `custom TGA header type=2 uncompressed true-color (type=${tgaBuf[2]})`);
  t.assert(tgaBuf.readUInt16LE(12) === 320 && tgaBuf.readUInt16LE(14) === 200, `custom TGA header is 320x200 (${tgaBuf.readUInt16LE(12)}x${tgaBuf.readUInt16LE(14)})`);
  t.assert(tgaBuf[16] === 32, `custom TGA pixel depth 32 (got ${tgaBuf[16]})`);
  t.note(`wrote custom TGA ${tgaPath} bytes=${tgaBuf.length}`);

  await t.uploadFirst([tgaPath]);
  await t.page.waitForTimeout(1000);
  const uploadedName = await t.page.evaluate(() => {
    const el = document.querySelector('input[type="file"]');
    return el && el.files && el.files[0] ? el.files[0].name : '';
  }).catch(() => '');
  const bodyHasName = await t.page.evaluate((n) => (document.body.innerText || '').includes(n), tgaName).catch(() => false);
  t.assert(uploadedName === tgaName || bodyHasName, `upload reflected custom TGA (input=${uploadedName}, bodyHasName=${bodyHasName})`);

  // Custom customer action: resize to fit 160x100 (exact half of 320x200).
  // Fields are named width/height per page markup; fall back to first number inputs if needed.
  let filled = false;
  try {
    await t.fill('width', '160');
    await t.fill('height', '100');
    filled = true;
  } catch (e) {
    t.note(`fill by name failed: ${e.message}`);
  }
  if (!filled) {
    const nums = t.page.locator('input[type="number"]');
    if (await nums.count() >= 2) {
      await nums.nth(0).fill('160');
      await nums.nth(1).fill('100');
    }
  }
  const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
  // If named inputs absent, read number inputs
  let w2 = wVal, h2 = hVal;
  if (!w2 || !h2) {
    const vals = await t.page.evaluate(() => [...document.querySelectorAll('input[type="number"]')].map((e) => e.value));
    w2 = vals[0] || ''; h2 = vals[1] || '';
  }
  t.assert(w2 === '160' && h2 === '100', `width/height fields set to 160x100 (${w2}x${h2})`);

  const convertCount = await t.page.getByRole('button', { name: /Convert TGA to GIF/i }).count();
  t.assert(convertCount > 0, `Convert TGA to GIF button present (count=${convertCount})`);

  await t.clickButton(/Convert TGA to GIF/i);
  t.note('clicked Convert TGA to GIF');

  // Poll until a real download link / error appears (avoid placeholder false-positive).
  let settledKind = 'timeout';
  let lastError = '';
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    lastError = await t.errorText().catch(() => '');
    if (lastError) { settledKind = 'error'; break; }
    const hasDl = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    if (hasDl) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled=${settledKind} error=${lastError}`);
  t.assert(!lastError, `no tool error${lastError ? ': ' + lastError : ''}`);
  t.assert(settledKind === 'output', `download link appeared (settled=${settledKind})`);

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'clicked Download link');
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured via saveDownloads (count=${saved.length})`);
  t.assert(saved.length > 0 && saved.every((d) => d.bytes > 0), `download(s) non-empty ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0 && saved.some((d) => d.magic === 'gif'), `download magic is gif ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0 && /\.gif$/i.test(saved[0].name), `download filename ends .gif: ${saved[0] && saved[0].name}`);

  if (saved.length > 0) {
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'tga-to-gif', saved[0].name);
    t.assert(fs.existsSync(dest), `saved GIF exists on disk: ${dest}`);
    if (fs.existsSync(dest)) {
      const gif = fs.readFileSync(dest);
      const header = gif.subarray(0, 6).toString();
      t.assert(header.startsWith('GIF8'), `GIF header GIF8 (${header}, bytes=${gif.length})`);
      const gw = gif.readUInt16LE(6), gh = gif.readUInt16LE(8);
      t.assert(gw === 160 && gh === 100, `resized GIF dimensions are 160x100 (got ${gw}x${gh})`);
      t.note(`gif header=${header} dims=${gw}x${gh} bytes=${gif.length} file=${saved[0].name}`);
    }
  }
}
