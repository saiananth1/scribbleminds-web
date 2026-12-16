import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  const W = 384, H = 240;

  // --- Generate a genuine BMP by drawing in-page (no BMP fixture exists) ---
  // Draw a distinctive canvas, read pixels, encode a standard 24-bit bottom-up BMP.
  const b64 = await t.page.evaluate(async ([W, H]) => {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#1d4ed8');
    grad.addColorStop(1, '#06b6d4');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f97316';
    ctx.beginPath(); ctx.arc(W - 64, H - 56, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(24, 150, 180, 54);
    ctx.fillStyle = '#111827'; ctx.font = '700 26px sans-serif';
    ctx.fillText('BMPQA-384', 36, 186);
    ctx.fillStyle = '#fef08a'; ctx.font = '700 30px sans-serif';
    ctx.fillText('Custom BMP', 24, 60);
    const img = ctx.getImageData(0, 0, W, H).data;
    const rowSize = Math.floor((24 * W + 31) / 32) * 4;
    const pixelBytes = rowSize * H;
    const buf = new ArrayBuffer(54 + pixelBytes);
    const dv = new DataView(buf);
    const u8 = new Uint8Array(buf);
    // BITMAPFILEHEADER
    u8[0] = 0x42; u8[1] = 0x4d; // BM
    dv.setUint32(2, 54 + pixelBytes, true);
    dv.setUint32(10, 54, true);
    // BITMAPINFOHEADER
    dv.setUint32(14, 40, true);
    dv.setInt32(18, W, true);
    dv.setInt32(22, H, true); // positive = bottom-up
    dv.setUint16(26, 1, true);
    dv.setUint16(28, 24, true);
    dv.setUint32(30, 0, true);
    dv.setUint32(34, pixelBytes, true);
    dv.setInt32(38, 2835, true);
    dv.setInt32(42, 2835, true);
    let p = 54;
    for (let y = H - 1; y >= 0; y--) {
      const rowStart = p;
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        u8[p++] = img[i + 2]; // B
        u8[p++] = img[i + 1]; // G
        u8[p++] = img[i];     // R
      }
      p = rowStart + rowSize;
    }
    let bin = '';
    const chunk = 8192;
    for (let i = 0; i < u8.length; i += chunk) {
      bin += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    return btoa(bin);
  }, [W, H]);

  const bmpBuf = Buffer.from(b64, 'base64');
  const bmpPath = path.join(t.fixtures, 'custom-bmp-qa.bmp');
  fs.writeFileSync(bmpPath, bmpBuf);
  t.assert(bmpBuf.length > 100000 && bmpBuf.subarray(0, 2).toString() === 'BM',
    `generated genuine BMP fixture (${bmpBuf.length} bytes, BM header, ${W}x${H})`);
  t.note(`BMP bytes=${bmpBuf.length} header=${bmpBuf.subarray(0,2).toString()}`);

  // --- Open the tool page like a customer ---
  await t.goto();
  await t.page.waitForTimeout(800);
  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/BMP\s+to\s+JPG/i.test(heading || ''), `heading mentions BMP to JPG: "${heading}"`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'file input present');
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`file accept: ${accept}`);
  t.assert(/bmp/i.test(accept || ''), `file input accepts .bmp (${accept})`);

  // Accessible-name lookup can miss the run button before upload/hydration; check the DOM submit button.
  const convertBtnCount = await t.page.evaluate(() =>
    [...document.querySelectorAll('button')].filter((b) => /Convert BMP to JPG/i.test(b.textContent || '')).length
  ).catch(() => 0);
  t.assert(convertBtnCount > 0, `primary Convert BMP to JPG button present in DOM (count=${convertBtnCount})`);
  t.note(`convert buttons in DOM: ${convertBtnCount}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose BMP|drag.*BMP|Source image/i.test(bodyText), 'source upload instructions visible');

  // --- Upload MY custom BMP and set a custom quality (real customer action) ---
  await t.uploadFirst(['custom-bmp-qa.bmp']);
  await t.page.waitForTimeout(800);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  const uploadedShown = /custom-bmp-qa\.bmp/i.test(afterUpload);
  t.note(`uploaded filename shown in UI: ${uploadedShown}`);
  // Filename display is a bonus signal; the download dimension check below is the hard proof.
  t.assert(uploadedShown, 'UI shows uploaded custom-bmp-qa.bmp filename');

  // Custom quality value (not the default 92) proves the settings path was exercised.
  try {
    await t.fill('quality', '88');
    const qval = await t.page.locator('input[name="quality"]').first().inputValue().catch(() => '');
    t.assert(qval === '88', `quality field set to custom value 88 (got "${qval}")`);
  } catch (e) {
    t.note(`quality fill failed/skipped: ${String(e).slice(0, 200)}`);
  }

  // --- Run the conversion the way a customer would ---
  await t.clickButton(/Convert BMP to JPG/i);

  // Poll generously until a real download result appears (avoid waitSettled placeholder false-positive).
  let hasDownloadLink = false;
  let lastErr = '';
  const started = Date.now();
  while (Date.now() - started < 60000) {
    lastErr = await t.errorText().catch(() => '');
    if (lastErr) break;
    hasDownloadLink = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') &&
        ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    const outs = await t.outputText().catch(() => '');
    if (hasDownloadLink && (t.downloads.length > 0 || /download|custom-bmp|\.jpg/i.test(outs || ''))) break;
    if (hasDownloadLink && Date.now() - started > 4000) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`poll done hasDownloadLink=${hasDownloadLink} err="${lastErr}" downloadsSoFar=${t.downloads.length}`);
  t.assert(!lastErr, `no tool error after convert${lastErr ? `: ${lastErr}` : ''}`);
  t.assert(hasDownloadLink, 'download result link appeared after conversion');

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink=${clicked}`);
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'a download was captured');
  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 500), `download(s) non-empty: ${saved.map(d => d.bytes).join(',')} bytes`);
    t.assert(saved.some((d) => d.magic === 'jpeg'), `download magic is jpeg (got ${saved.map(d => d.magic).join(',')})`);
    t.assert(saved.some((d) => /\.jpe?g$/i.test(d.name)), `download filename ends .jpg/.jpeg (${saved.map(d => d.name).join(',')})`);
    t.assert(saved.every((d) => d.bytes < bmpBuf.length), `JPEG (${saved[0].bytes}B) smaller than source BMP (${bmpBuf.length}B)`);
  }

  // --- Semantic verification: decode the downloaded JPEG and check dimensions + colour ---
  if (saved.length && saved[0].bytes > 0) {
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', t.slug, saved[0].name);
    // Fallback: search DL dir
    let buf;
    try { buf = fs.readFileSync(dlPath); }
    catch {
      const dir = path.join(process.cwd(), '.scratch', 'downloads', t.slug);
      const files = fs.readdirSync(dir).filter(f => /\.jpe?g$/i.test(f));
      buf = files.length ? fs.readFileSync(path.join(dir, files[0])) : Buffer.alloc(0);
      t.note(`fallback dl files: ${files.join(',')}`);
    }
    t.assert(buf.length > 0 && buf[0] === 0xff && buf[1] === 0xd8, `JPEG SOI magic FF D8 (${buf.length} bytes)`);
    const dims = await t.page.evaluate(async (b64data) => {
      const bytes = Uint8Array.from(atob(b64data), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: 'image/jpeg' });
      const bmp = await createImageBitmap(blob);
      const c = document.createElement('canvas');
      c.width = bmp.width; c.height = bmp.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(bmp, 0, 0);
      const tl = ctx.getImageData(8, 8, 1, 1).data;
      const mid = ctx.getImageData(Math.floor(bmp.width/2), 40, 1, 1).data;
      return { w: bmp.width, h: bmp.height, tl: [tl[0], tl[1], tl[2]], mid: [mid[0], mid[1], mid[2]] };
    }, buf.toString('base64')).catch((e) => ({ error: String(e) }));
    t.note(`decoded JPEG: ${JSON.stringify(dims)}`);
    t.assert(dims && dims.w === W && dims.h === H, `output dimensions ${dims?.w}x${dims?.h} match custom BMP ${W}x${H} (not sample/default)`);
    // Top-left should be blue-ish (gradient start #1d4ed8, JPEG-lossy tolerance)
    if (dims && dims.tl) {
      const [r, g, b] = dims.tl;
      t.assert(b > r + 30 && b > g, `top-left pixel is blue-ish r=${r} g=${g} b=${b} (custom gradient, not blank)`);
    }
  }

  await t.screenshot().catch(() => {});
}
