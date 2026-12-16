import fs from 'node:fs';
import path from 'node:path';

function jpegDimensions(buf) {
  if (!buf || buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let off = 2;
  while (off + 9 < buf.length) {
    if (buf[off] !== 0xff) { off++; continue; }
    const marker = buf[off + 1];
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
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
  // --- Generate a genuine custom TGA (my own realistic input, not Try sample) ---
  // 160x96, 32-bit uncompressed true-color (image type 2), top-origin (descriptor 0x20).
  // Vertical bands (invariant to row flip): left blue, middle orange, right transparent.
  const W = 160, H = 96;
  const header = Buffer.alloc(18);
  header[1] = 0; // no color map
  header[2] = 2; // uncompressed true-color
  header.writeUInt16LE(W, 12);
  header.writeUInt16LE(H, 14);
  header[16] = 32; // bits per pixel
  header[17] = 0x20; // top-left origin
  const pixels = Buffer.alloc(W * H * 4);
  let p = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r, g, b, a = 255;
      if (x < 53) { r = 29; g = 78; b = 216; }        // blue
      else if (x < 107) { r = 249; g = 115; b = 22; } // orange
      else { r = 0; g = 0; b = 0; a = 0; }            // transparent -> JPG should flatten to white
      // Add a subtle y-gradient within opaque bands so it's not a pure flat file
      if (a === 255) { const d = Math.round((y / H) * 20); r = Math.max(0, r - d); g = Math.max(0, g - d); b = Math.max(0, b - d); }
      pixels[p++] = b; pixels[p++] = g; pixels[p++] = r; pixels[p++] = a; // BGRA
    }
  }
  const tgaBuf = Buffer.concat([header, pixels]);
  const tgaName = 'custom-tga-qa7741.tga';
  const tgaPath = path.join(t.fixtures, tgaName);
  fs.writeFileSync(tgaPath, tgaBuf);
  t.assert(tgaBuf.length === 18 + W * H * 4 && tgaBuf[2] === 2 && tgaBuf[16] === 32,
    `generated genuine TGA fixture (${tgaBuf.length} bytes, type2 32bpp ${W}x${H})`);
  t.note(`TGA bytes=${tgaBuf.length} path=${tgaPath}`);

  // --- (1) Open page, verify heading/controls ---
  await t.goto();
  await t.page.waitForTimeout(1000);
  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/TGA\s+to\s+JPG/i.test(heading || ''), `heading mentions TGA to JPG: "${heading}"`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'file input present');
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`file accept: ${accept}`);
  t.assert(/tga/i.test(accept || ''), `file input accepts .tga (${accept})`);

  const convertBtnCount = await t.page.evaluate(() =>
    [...document.querySelectorAll('button')].filter((b) => /Convert TGA to JPG/i.test(b.textContent || '')).length
  ).catch(() => 0);
  t.assert(convertBtnCount > 0, `primary Convert TGA to JPG button present in DOM (count=${convertBtnCount})`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose TGA|drag.*files|TGA \(.tga/i.test(bodyText), 'upload instructions (Choose TGA / .tga) visible');

  // --- (2) Upload MY custom TGA ---
  await t.uploadFirst([tgaName]);
  await t.page.waitForTimeout(1200);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  const uploadedShown = new RegExp(tgaName.replace(/\./g, '\\.'), 'i').test(afterUpload);
  t.note(`uploaded filename shown: ${uploadedShown}; snippet: ${afterUpload.slice(0, 400).replace(/\s+/g, ' ')}`);
  t.assert(uploadedShown, `UI shows uploaded ${tgaName} filename (proof custom input, not sample/default)`);

  // --- Custom customer options: resize to 120x72 (0.75x of 160x96), quality 85 (not default 92) ---
  try {
    await t.fill('width', '120');
    await t.fill('height', '72');
    await t.fill('quality', '85');
    const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
    const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
    const qVal = await t.page.locator('input[name="quality"]').first().inputValue().catch(() => '');
    t.note(`custom fields width=${wVal} height=${hVal} quality=${qVal}`);
    t.assert(wVal === '120' && hVal === '72' && qVal === '85',
      `custom options entered width=120 height=72 quality=85 (got width=${wVal} height=${hVal} quality=${qVal})`);
  } catch (e) {
    t.note(`custom fill failed: ${String(e).slice(0, 300)}`);
    t.assert(false, `custom width/height/quality fill failed: ${String(e).slice(0, 200)}`);
  }

  // --- (3) Run conversion the way a customer would ---
  await t.clickButton(/Convert TGA to JPG/i);

  // Poll until output reflects MY custom input (avoid waitSettled placeholder false-positive)
  let hasDownloadLink = false;
  let lastErr = '';
  let lastStatus = '';
  const started = Date.now();
  const TIMEOUT = 90000;
  while (Date.now() - started < TIMEOUT) {
    lastErr = await t.errorText().catch(() => '');
    if (lastErr) break;
    lastStatus = await t.page.evaluate(() => {
      const el = document.querySelector('[data-status], [role="status"], [data-wb-output]');
      return el ? (el.textContent || '').trim().slice(0, 300) : '';
    }).catch(() => '');
    hasDownloadLink = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') &&
        ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    const bodyNow = await t.page.locator('body').innerText().catch(() => '');
    const reflectsCustom = /custom-tga-qa7741\.jpg/i.test(bodyNow) || /custom-tga-qa7741/i.test(bodyNow);
    if (hasDownloadLink && reflectsCustom && Date.now() - started > 2000) break;
    if (hasDownloadLink && Date.now() - started > 15000) break;
    await t.page.waitForTimeout(700);
  }
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  t.note(`poll done after ${elapsed}s hasDownloadLink=${hasDownloadLink} err="${lastErr}" status="${lastStatus.slice(0, 300)}"`);
  t.assert(!lastErr, `no tool error after convert${lastErr ? `: ${lastErr}` : ''}`);
  t.assert(hasDownloadLink, 'download result link appeared after conversion');

  if (lastErr || !hasDownloadLink) {
    await t.screenshot().catch(() => {});
    return;
  }

  // --- (4) Capture download, verify JPEG magic/name/dimensions/pixels ---
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink=${clicked}`);
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(1200);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'a download was captured');
  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 300), `download(s) non-empty: ${saved.map(d => d.bytes).join(',')} bytes`);
    t.assert(saved.some((d) => d.magic === 'jpeg'), `download magic is jpeg (got ${saved.map(d => d.magic).join(',')})`);
    t.assert(saved.some((d) => /\.jpe?g$/i.test(d.name)), `download filename ends .jpg/.jpeg (${saved.map(d => d.name).join(',')})`);
    t.assert(saved.some((d) => /custom-tga-qa7741/i.test(d.name)), `download derived from uploaded custom TGA name (${saved.map(d => d.name).join(',')})`);
  }

  if (saved.length && saved[0].bytes > 0) {
    const dir = path.join(process.cwd(), '.scratch', 'downloads', t.slug);
    let buf = Buffer.alloc(0);
    let usedName = saved[0].name;
    try { buf = fs.readFileSync(path.join(dir, saved[0].name)); }
    catch {
      const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.jpe?g$/i.test(f)) : [];
      if (files.length) { usedName = files[0]; buf = fs.readFileSync(path.join(dir, files[0])); }
      t.note(`fallback dl files: ${files.join(',')}`);
    }
    t.assert(buf.length > 2 && buf[0] === 0xff && buf[1] === 0xd8, `JPEG SOI magic FF D8 in ${usedName} (${buf.length} bytes)`);
    const dims = jpegDimensions(buf);
    t.note(`JPEG SOF dimensions: ${JSON.stringify(dims)}`);
    t.assert(!!dims, 'JPEG SOF dimensions parseable');
    if (dims) {
      t.assert(dims.w === 120 && dims.h === 72,
        `output dimensions ${dims.w}x${dims.h} match custom resize 120x72 (source 160x96, not sample/default)`);
    }
    // Decode in browser: left blue, middle orange, right transparent->white
    const decoded = await t.page.evaluate(async (b64data) => {
      const bytes = Uint8Array.from(atob(b64data), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: 'image/jpeg' });
      const bmp = await createImageBitmap(blob);
      const c = document.createElement('canvas');
      c.width = bmp.width; c.height = bmp.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(bmp, 0, 0);
      const px = (x, y) => { const d = ctx.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]]; };
      return { w: bmp.width, h: bmp.height, left: px(8, 36), mid: px(60, 36), right: px(112, 36) };
    }, buf.toString('base64')).catch((e) => ({ error: String(e).slice(0, 300) }));
    t.note(`decoded JPEG: ${JSON.stringify(decoded)}`);
    if (decoded && decoded.left) {
      const [lr, lg, lb] = decoded.left;
      t.assert(lb > lr + 30 && lb > lg + 20, `left band blue-ish in output r=${lr} g=${lg} b=${lb} (custom TGA left band)`);
      const [mr, mg, mb] = decoded.mid;
      t.assert(mr > mg + 40 && mr > mb + 60, `middle band orange in output r=${mr} g=${mg} b=${mb} (custom TGA middle band)`);
      const [rr, rg, rb] = decoded.right;
      t.assert(rr > 200 && rg > 200 && rb > 200, `right transparent band flattened to white r=${rr} g=${rg} b=${rb} (JPG white flatten)`);
    } else {
      t.assert(false, `browser decode of JPEG failed: ${JSON.stringify(decoded)}`);
    }
  }

  await t.screenshot().catch(() => {});
}
