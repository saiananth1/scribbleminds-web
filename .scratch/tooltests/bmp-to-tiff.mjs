import fs from 'node:fs';
import path from 'node:path';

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
      const tag = u16(e);
      const type = u16(e + 2);
      const cnt = u32(e + 4);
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
      const anchors = [...document.querySelectorAll('a')];
      const dls = anchors.map((a) => ({
        download: a.getAttribute('download') || '',
        aria: a.getAttribute('aria-label') || '',
        text: (a.textContent || '').trim().slice(0, 200),
        href: (a.getAttribute('href') || '').slice(0, 40),
      })).filter((d) => /download/i.test(d.text) || d.download || d.aria);
      const resultText = document.body ? document.body.innerText.slice(0, 5000) : '';
      return {
        dls,
        hasTiff: dls.some((d) => /\.(tiff|tif)\b/i.test(d.download) || /\.(tiff|tif)\b/i.test(d.aria)),
        resultText,
      };
    }).catch(() => null);
    if (last && last.hasTiff && /160/.test(last.resultText || '')) return { kind: 'output', state: last };
    if (last && last.hasTiff && Date.now() - started > 8000) return { kind: 'output', state: last };
    await t.page.waitForTimeout(500);
  }
  return { kind: 'timeout', state: last };
}

export default async function run(t) {
  // --- Generate a genuine BMP (no *-to-bmp converter exists; png-to-bmp returns 404) ---
  // Encode a real 24-bit bottom-up BMP from a drawn canvas, distinctive 320x200.
  const W = 320, H = 200;
  const b64 = await t.page.evaluate(async ([W, H]) => {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#7c3aed');
    grad.addColorStop(1, '#0ea5e9');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.arc(W - 56, H - 48, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(20, 132, 190, 48);
    ctx.fillStyle = '#111827'; ctx.font = '700 24px sans-serif';
    ctx.fillText('BMP-TIFF-QA', 32, 164);
    ctx.fillStyle = '#fef08a'; ctx.font = '700 30px sans-serif';
    ctx.fillText('Custom BMP', 20, 56);
    const img = ctx.getImageData(0, 0, W, H).data;
    const rowSize = Math.floor((24 * W + 31) / 32) * 4;
    const pixelBytes = rowSize * H;
    const buf = new ArrayBuffer(54 + pixelBytes);
    const dv = new DataView(buf);
    const u8 = new Uint8Array(buf);
    u8[0] = 0x42; u8[1] = 0x4d;
    dv.setUint32(2, 54 + pixelBytes, true);
    dv.setUint32(10, 54, true);
    dv.setUint32(14, 40, true);
    dv.setInt32(18, W, true);
    dv.setInt32(22, H, true);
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
        u8[p++] = img[i + 2]; u8[p++] = img[i + 1]; u8[p++] = img[i];
      }
      p = rowStart + rowSize;
    }
    let bin = '';
    const chunk = 8192;
    for (let i = 0; i < u8.length; i += chunk) bin += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    return btoa(bin);
  }, [W, H]);
  const bmpBuf = Buffer.from(b64, 'base64');
  const bmpName = 'custom-bmp-to-tiff.bmp';
  const bmpPath = path.join(t.fixtures, bmpName);
  fs.writeFileSync(bmpPath, bmpBuf);
  t.assert(bmpBuf.length > 100000 && bmpBuf.subarray(0, 2).toString() === 'BM', `generated genuine BMP ${W}x${H} (${bmpBuf.length} bytes, BM header) at ${bmpPath}`);
  t.note(`BMP bytes=${bmpBuf.length}`);

  // --- Open page like a customer ---
  await t.goto();
  await t.page.waitForTimeout(800);
  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/convert bmp to tiff/i.test(heading), `heading is Convert BMP to TIFF (got: ${heading})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'file input present');
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`file accept: ${accept}`);
  t.assert(/bmp/i.test(accept || '') || (await t.page.locator('body').innerText()).includes('.bmp'), `file input accepts .bmp (accept=${accept})`);

  const convertBtnCount = await t.page.evaluate(() =>
    [...document.querySelectorAll('button')].filter((b) => /Convert BMP to TIFF/i.test(b.textContent || '')).length
  ).catch(() => 0);
  t.assert(convertBtnCount > 0, `primary Convert BMP to TIFF button present (count=${convertBtnCount})`);

  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  t.assert(hasWidth > 0 && hasHeight > 0, `width/height fields present (w=${hasWidth} h=${hasHeight})`);
  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose BMP|drag.*BMP|Source image/i.test(bodyText), 'source upload instructions visible');

  // --- Upload OUR custom BMP + custom resize 160x100 (real use case, not Try sample) ---
  await t.uploadFirst([bmpName]);
  await t.page.waitForTimeout(800);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/custom-bmp-to-tiff\.bmp/i.test(afterUpload), 'UI shows uploaded custom-bmp-to-tiff.bmp filename');

  await t.fill('width', '160');
  await t.fill('height', '100');
  const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
  t.assert(wVal === '160' && hVal === '100', `custom resize entered (width=${wVal}, height=${hVal})`);

  // --- Run tool like a customer ---
  await t.clickButton(/Convert BMP to TIFF/i);

  const poll = await pollForTiff(t, 90000);
  t.note(`poll: ${poll.kind} error=${poll.error || ''} dls=${JSON.stringify(poll.state?.dls || [])}`);
  if (poll.kind === 'error') { t.assert(false, `bmp-to-tiff error: ${poll.error}`); return; }
  t.assert(poll.kind === 'output', 'conversion produced a .tiff download link reflecting custom input');
  if (poll.state) t.assert(/160/.test(poll.state.resultText || ''), 'result text mentions custom 160 width');

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink=${clicked}`);
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'a download was captured');
  const tiffDl = saved.find((d) => /\.(tiff|tif)$/i.test(d.name || '')) || saved[saved.length - 1];
  if (!tiffDl) { t.assert(false, 'no TIFF download found'); return; }
  t.assert(tiffDl.bytes > 1000, `download non-empty (${tiffDl.bytes} bytes, name=${tiffDl.name})`);
  t.assert(/\.(tiff|tif)$/i.test(tiffDl.name || ''), `download filename ends .tiff/.tif (got ${tiffDl.name})`);

  // --- Semantic verification: TIFF magic + IFD dimensions ---
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', t.slug, tiffDl.name);
  let buf;
  try { buf = fs.readFileSync(dlPath); }
  catch (e) { t.assert(false, `cannot read TIFF at ${dlPath}: ${String(e).slice(0, 200)}`); return; }
  t.note(`tiff head: ${[...buf.subarray(0, 4)].join(',')} (${buf.subarray(0, 4).toString('latin1')}) bytes=${buf.length}`);
  t.assert(isTiff(buf), 'download magic is TIFF (II*\\0 or MM\\0*)');
  const dims = tiffDimensions(buf);
  t.note(`tiff dimensions: ${JSON.stringify(dims)}`);
  t.assert(!!dims, 'TIFF IFD dimensions parseable');
  if (dims) t.assert(dims.w === 160 && dims.h === 100, `output resized to custom 160x100 (got ${dims.w}x${dims.h}, source was ${W}x${H})`);
}
