import fs from 'node:fs';
import path from 'node:path';

function makeCustomTga(filePath) {
  // Valid uncompressed true-color TGA: type 2, 32bpp BGRA, top-origin (desc 0x20)
  // Distinctive size 72x44 and pattern: left opaque red gradient, right semi-transparent blue.
  const W = 72, H = 44;
  const header = Buffer.alloc(18);
  header.writeUInt8(0, 0); // id length
  header.writeUInt8(0, 1); // color map type
  header.writeUInt8(2, 2); // image type: uncompressed true-color
  header.writeUInt16LE(0, 3);
  header.writeUInt16LE(0, 5);
  header.writeUInt8(0, 7);
  header.writeUInt16LE(0, 8);
  header.writeUInt16LE(0, 10);
  header.writeUInt16LE(W, 12);
  header.writeUInt16LE(H, 14);
  header.writeUInt8(32, 16); // bits per pixel
  header.writeUInt8(0x20, 17); // top-origin
  const pixels = Buffer.alloc(W * H * 4);
  let o = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const left = x < W / 2;
      const r = left ? Math.round(180 + (x / W) * 60) : 30;
      const g = left ? Math.round((y / H) * 120) : Math.round((y / H) * 180);
      const b = left ? 40 : Math.round(200 - (x / W) * 80);
      const a = left ? 255 : 128;
      pixels[o++] = b;
      pixels[o++] = g;
      pixels[o++] = r;
      pixels[o++] = a;
    }
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, Buffer.concat([header, pixels]));
  return { W, H, bytes: 18 + pixels.length };
}

function parseTiffDims(buf) {
  if (buf.length < 8) return {};
  const le = buf[0] === 0x49 && buf[1] === 0x49;
  const be = buf[0] === 0x4d && buf[1] === 0x4d;
  if (!le && !be) return { magicOk: false };
  const u16 = (off) => le ? buf.readUInt16LE(off) : buf.readUInt16BE(off);
  const u32 = (off) => le ? buf.readUInt32LE(off) : buf.readUInt32BE(off);
  if (u16(2) !== 42) return { magicOk: false };
  const ifdOff = u32(4);
  const dims = { magicOk: true, le };
  if (ifdOff + 2 > buf.length) return dims;
  const n = u16(ifdOff);
  for (let i = 0; i < n; i++) {
    const e = ifdOff + 2 + i * 12;
    if (e + 12 > buf.length) break;
    const tag = u16(e);
    const type = u16(e + 2);
    // count at e+4, value/offset at e+8
    let val = null;
    if (type === 3) val = u16(e + 8); // SHORT
    else if (type === 4) val = u32(e + 8); // LONG
    else if (type === 1) val = buf[e + 8];
    if (tag === 256) dims.width = val;
    if (tag === 257) dims.height = val;
    if (tag === 258) dims.bitsPerSample = val;
    if (tag === 259) dims.compression = val;
    if (tag === 277) dims.samplesPerPixel = val;
  }
  return dims;
}

export default async function run(t) {
  const customPath = path.join(process.cwd(), '.scratch', 'fixtures', 'custom-tga-to-tiff-qa7741.tga');
  const info = makeCustomTga(customPath);
  t.note(`generated custom TGA ${info.W}x${info.H} ${info.bytes} bytes at ${customPath}`);

  await t.goto();
  await t.page.waitForTimeout(1200);
  const h = await t.heading();
  t.assert(/Convert TGA to TIFF/i.test(h || ''), `heading is Convert TGA to TIFF (got: ${h})`);
  t.assert(await t.page.locator('input[type="file"]').count() >= 1, 'file input present');
  t.assert(await t.page.locator('input[name="width"]').count() >= 1, 'width field present');
  t.assert(await t.page.locator('input[name="height"]').count() >= 1, 'height field present');

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(800);
  const afterUpload = await t.page.evaluate(() => document.body.innerText.slice(0, 4000)).catch(() => '');
  t.note(`after upload text snippet: ${afterUpload.replace(/\s+/g, ' ').slice(0, 500)}`);
  t.assert(/custom-tga-to-tiff-qa7741\.tga/i.test(afterUpload) || /72/.test(afterUpload), 'uploaded custom TGA reflected on page (filename or 72 dimension)');

  // Custom parameter change: resize to exactly half, 36x22 (same aspect)
  await t.fill('width', '36');
  await t.fill('height', '22');
  const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
  t.assert(wVal === '36' && hVal === '22', `width/height fields set to 36/22 (got ${wVal}/${hVal})`);

  // Click primary action the way a customer would
  let clicked = false;
  try {
    await t.page.locator('button[data-run]').first().click({ timeout: 5000 });
    clicked = true;
  } catch {
    await t.clickButton(/Convert TGA to TIFF/);
    clicked = true;
  }
  t.assert(clicked, 'clicked primary Convert TGA to TIFF button');

  // Poll until a real download link / output appears (avoid placeholder false-positive)
  let settled = null;
  for (let i = 0; i < 40; i++) {
    const err = await t.errorText();
    if (err) { settled = { kind: 'error', error: err }; break; }
    const hasDl = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') && (((a).hasAttribute('download')) || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    const out = await t.outputText();
    if (hasDl || t.downloads.length > 0 || (out && /\.tiff|\b36\b.*\b22\b/i.test(out))) {
      settled = { kind: 'output', output: out };
      break;
    }
    await t.page.waitForTimeout(700);
  }
  if (!settled) {
    const ws = await t.waitSettled(8000);
    settled = ws;
  }
  t.assert(settled && settled.kind === 'output', `tool settled to output (got ${JSON.stringify(settled)} err=${await t.errorText()})`);
  if (settled && settled.kind === 'error') {
    t.assert(false, `tool error: ${settled.error}`);
    return;
  }

  const gotDlClick = await t.clickDownloadLink();
  t.note(`clickDownloadLink=${gotDlClick}`);
  await t.page.waitForTimeout(800);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured');
  t.assert(saved.length > 0 && saved.every((d) => d.bytes > 0), 'download(s) non-empty');
  const tiffDl = saved.find((d) => /\.tiff?$/i.test(d.name)) || saved[0];
  t.assert(tiffDl && /\.tiff?$/i.test(tiffDl.name || ''), `download filename is TIFF (got ${tiffDl && tiffDl.name})`);

  if (tiffDl) {
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'tga-to-tiff', tiffDl.name);
    if (fs.existsSync(dlPath)) {
      const buf = fs.readFileSync(dlPath);
      const dims = parseTiffDims(buf);
      t.note(`TIFF parse: ${JSON.stringify(dims)} bytes=${buf.length} head=${buf.subarray(0, 8).toString('hex')}`);
      t.assert(dims.magicOk === true, `TIFF magic II/MM 42 present (head ${buf.subarray(0, 4).toString('hex')})`);
      t.assert(dims.width === 36 && dims.height === 22, `TIFF dimensions are custom 36x22 (got ${dims.width}x${dims.height})`);
      t.assert(buf.length > 200, `TIFF bytes >200 (got ${buf.length})`);
    } else {
      t.assert(false, `downloaded file not found at ${dlPath}`);
    }
  }
}
