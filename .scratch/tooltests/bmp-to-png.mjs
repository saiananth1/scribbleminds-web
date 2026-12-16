import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.assert(/BMP\s+to\s+PNG/i.test(heading), `heading is BMP to PNG: ${heading.trim()}`);
  t.note(`heading: ${heading.trim()}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.assert(/bmp/i.test(accept || ''), `file input accepts BMP: ${accept}`);
  const controls = await t.page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    const body = document.body.innerText || '';
    return { btns, hasBmpHint: /BMP \(\.bmp\)/.test(body), hasWidth: /Width \(px\)/.test(body) };
  }).catch(() => ({}));
  t.note(`controls: ${JSON.stringify(controls).slice(0, 1200)}`);
  t.assert(controls.hasBmpHint, 'page shows BMP (.bmp) source hint');
  // Width/height options appear in OUTPUT OPTIONS after a file is chosen (seen in output snippet); checked after upload below.

  // Generate a genuine custom BMP in-page: 364x228 canvas, encoded 24-bit BMP (BGR, bottom-up).
  // Distinct odd dimensions so output size proves OUR input was used.
  const b64 = await t.page.evaluate(async () => {
    const w = 364, h = 228;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#7c3aed'); grad.addColorStop(1, '#06b6d4');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#111827'; ctx.fillRect(0, h - 40, w, 40);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 32px sans-serif';
    ctx.fillText('PNG QA 9021', 28, 96);
    ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(w - 56, h - 84, 27, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(24, 140, w - 48, 18);
    const data = ctx.getImageData(0, 0, w, h).data;
    const rowSize = Math.floor((24 * w + 31) / 32) * 4;
    const pixelSize = rowSize * h;
    const fileSize = 54 + pixelSize;
    const buf = new Uint8Array(fileSize);
    const view = new DataView(buf.buffer);
    buf[0] = 0x42; buf[1] = 0x4d; // BM
    view.setUint32(2, fileSize, true);
    view.setUint32(10, 54, true);
    view.setUint32(14, 40, true);
    view.setInt32(18, w, true);
    view.setInt32(22, h, true);
    view.setUint16(26, 1, true);
    view.setUint16(28, 24, true);
    view.setUint32(30, 0, true);
    view.setUint32(34, pixelSize, true);
    view.setInt32(38, 2835, true);
    view.setInt32(42, 2835, true);
    let offset = 54;
    for (let y = h - 1; y >= 0; y--) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        buf[offset++] = data[i + 2];
        buf[offset++] = data[i + 1];
        buf[offset++] = data[i];
      }
      const pad = rowSize - w * 3;
      for (let p = 0; p < pad; p++) buf[offset++] = 0;
    }
    let bin = '';
    const CH = 0x8000;
    for (let i = 0; i < buf.length; i += CH) bin += String.fromCharCode.apply(null, buf.subarray(i, i + CH));
    return btoa(bin);
  });
  t.assert(!!b64 && b64.length > 100, `generated BMP base64 length=${(b64 || '').length}`);

  const bmpName = 'custom-bmp-to-png-qa.bmp';
  const bmpPath = path.join(t.fixtures, bmpName);
  fs.writeFileSync(bmpPath, Buffer.from(b64, 'base64'));
  const bmpBuf = fs.readFileSync(bmpPath);
  t.assert(bmpBuf[0] === 0x42 && bmpBuf[1] === 0x4d, `custom input has BM magic (bytes=${bmpBuf.length})`);
  t.assert(bmpBuf.readInt32LE(18) === 364 && bmpBuf.readInt32LE(22) === 228, `custom BMP header is 364x228 (${bmpBuf.readInt32LE(18)}x${bmpBuf.readInt32LE(22)})`);
  t.note(`wrote custom BMP ${bmpPath} bytes=${bmpBuf.length}`);

  await t.uploadFirst([bmpPath]);
  await t.page.waitForTimeout(1000);

  let recognized = false;
  for (let i = 0; i < 20; i++) {
    const state = await t.page.evaluate((n) => {
      const txt = document.body.innerText || '';
      const el = document.querySelector('input[type="file"]');
      return {
        hasName: txt.includes(n),
        inputName: el && el.files && el.files[0] ? el.files[0].name : '',
        has364: /364/.test(txt),
      };
    }, bmpName).catch(() => null);
    t.note(`after-upload poll ${i}: ${JSON.stringify(state)}`);
    if (state && (state.hasName || state.inputName === bmpName)) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognized, 'uploaded custom BMP filename is shown/recognized');
  const widthVisibleAfterUpload = await t.page.evaluate(() => /Width \(px\)/.test(document.body.innerText || '') && !!document.querySelector('input[name="width"]')).catch(() => false);
  t.assert(widthVisibleAfterUpload, 'Width (px) field present after upload');

  // Custom customer action: resize to fit 182x114 (exact half of 364x228).
  await t.fill('width', '182');
  await t.fill('height', '114');
  const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
  t.assert(wVal === '182' && hVal === '114', `width/height fields set to 182x114 (${wVal}x${hVal})`);

  const convertCount = await t.page.getByRole('button', { name: /Convert BMP to PNG/i }).count();
  t.assert(convertCount > 0, `Convert BMP to PNG button present after upload (count=${convertCount})`);
  t.note(`Convert button count after upload=${convertCount}`);

  await t.clickButton(/Convert BMP to PNG/i);
  t.note('clicked Convert BMP to PNG');

  // Poll until a real download link appears (avoid placeholder/default false-positive).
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
    if (t.downloads && t.downloads.length) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled=${settledKind} error=${lastError}`);
  t.assert(!lastError, `no tool error${lastError ? ': ' + lastError : ''}`);
  t.assert(settledKind === 'output', `download link appeared (settled=${settledKind})`);

  const outText = await t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    return out ? (out.textContent || '').trim() : (document.body.innerText || '').slice(0, 800);
  }).catch(() => '');
  t.note(`output-snippet: ${String(outText).slice(0, 400).replace(/\s+/g, ' ')}`);

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'clicked Download link');
  await t.page.waitForTimeout(1200);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured via saveDownloads (count=${saved.length})`);
  t.assert(saved.length > 0 && saved.every((d) => d.bytes > 0), `download(s) non-empty ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0 && saved.some((d) => d.magic === 'png'), `download magic is png ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0 && /\.png$/i.test(saved[0].name), `download filename ends .png: ${saved[0] && saved[0].name}`);

  if (saved.length > 0) {
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'bmp-to-png', saved[0].name);
    t.assert(fs.existsSync(dest), `saved PNG exists on disk: ${dest}`);
    if (fs.existsSync(dest)) {
      const png = fs.readFileSync(dest);
      const sigOk = png[0] === 0x89 && png[1] === 0x50 && png[2] === 0x4e && png[3] === 0x47 && png[4] === 0x0d && png[5] === 0x0a && png[6] === 0x1a && png[7] === 0x0a;
      t.assert(sigOk, `PNG signature 89 50 4E 47... (bytes=${png.length})`);
      const ihdr = png.subarray(12, 16).toString('ascii');
      t.assert(ihdr === 'IHDR', `first chunk is IHDR (got ${ihdr})`);
      const pw = png.readUInt32BE(16), ph = png.readUInt32BE(20);
      t.assert(pw === 182 && ph === 114, `resized PNG dimensions are 182x114 from custom 364x228 BMP (got ${pw}x${ph})`);
      t.note(`png IHDR=${ihdr} dims=${pw}x${ph} bytes=${png.length} file=${saved[0].name}`);
    }
  }
}
