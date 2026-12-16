import fs from 'node:fs';
import path from 'node:path';

function pngDimensions(buf) {
  if (!buf || buf.length < 24) return null;
  if (!(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

export default async function run(t) {
  // --- Generate a genuine custom TGA (my own realistic input, not Try sample) ---
  // 184x112, 32-bit uncompressed true-color (type 2), top-origin (desc 0x20).
  // Vertical bands: left blue, middle orange, right fully transparent (alpha preserved in PNG).
  const W = 184, H = 112;
  const header = Buffer.alloc(18);
  header[1] = 0;
  header[2] = 2; // uncompressed true-color
  header.writeUInt16LE(W, 12);
  header.writeUInt16LE(H, 14);
  header[16] = 32;
  header[17] = 0x20; // top-left origin
  const pixels = Buffer.alloc(W * H * 4);
  let p = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r, g, b, a = 255;
      if (x < 61) { r = 29; g = 78; b = 216; }
      else if (x < 123) { r = 249; g = 115; b = 22; }
      else { r = 220; g = 38; b = 38; a = 0; } // transparent right band (rgb under alpha should not become opaque)
      if (a === 255) { const d = Math.round((y / H) * 18); r = Math.max(0, r - d); g = Math.max(0, g - d); b = Math.max(0, b - d); }
      pixels[p++] = b; pixels[p++] = g; pixels[p++] = r; pixels[p++] = a; // BGRA
    }
  }
  const tgaBuf = Buffer.concat([header, pixels]);
  const tgaName = 'custom-tga-to-png-7741.tga';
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
  t.assert(/TGA\s+to\s+PNG/i.test(heading || ''), `heading mentions TGA to PNG: "${heading}"`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'file input present');
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`file accept: ${accept}`);
  t.assert(/tga/i.test(accept || ''), `file input accepts .tga (${accept})`);

  const convertBtnCount = await t.page.evaluate(() =>
    [...document.querySelectorAll('button')].filter((b) => /Convert TGA to PNG/i.test(b.textContent || '')).length
  ).catch(() => 0);
  t.assert(convertBtnCount > 0, `primary Convert TGA to PNG button present in DOM (count=${convertBtnCount})`);

  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  t.note(`width=${hasWidth} height=${hasHeight}`);
  t.assert(hasWidth > 0 && hasHeight > 0, 'width and height fields present');

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose TGA|drag.*files|\.tga/i.test(bodyText), 'upload instructions (Choose TGA / .tga) visible');

  // --- (2) Upload MY custom TGA ---
  await t.uploadFirst([tgaPath]);
  await t.page.waitForTimeout(1200);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  const uploadedShown = new RegExp(tgaName.replace(/\./g, '\\.'), 'i').test(afterUpload);
  t.note(`uploaded filename shown: ${uploadedShown}; snippet: ${afterUpload.slice(0, 500).replace(/\s+/g, ' ')}`);
  t.assert(uploadedShown, `UI shows uploaded ${tgaName} filename (proof custom input, not sample/default)`);

  // --- Custom customer option: resize to 138x84 (0.75x of 184x112) ---
  try {
    await t.fill('width', '138');
    await t.fill('height', '84');
    const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
    const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
    t.note(`custom fields width=${wVal} height=${hVal}`);
    t.assert(wVal === '138' && hVal === '84',
      `custom options entered width=138 height=84 (got width=${wVal} height=${hVal})`);
  } catch (e) {
    t.note(`custom fill failed: ${String(e).slice(0, 300)}`);
    t.assert(false, `custom width/height fill failed: ${String(e).slice(0, 200)}`);
  }

  // --- (3) Run conversion the way a customer would ---
  await t.clickButton(/Convert TGA to PNG/i);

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
    const reflectsCustom = /custom-tga-to-png-7741/i.test(bodyNow);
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

  // --- (4) Capture download, verify PNG magic/name/dimensions/pixels100 ---
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink=${clicked}`);
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(1200);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'a download was captured');
  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 300), `download(s) non-empty: ${saved.map(d => d.bytes).join(',')} bytes`);
    t.assert(saved.some((d) => d.magic === 'png'), `download magic is png (got ${saved.map(d => d.magic).join(',')})`);
    t.assert(saved.some((d) => /\.png$/i.test(d.name)), `download filename ends .png (${saved.map(d => d.name).join(',')})`);
    t.assert(saved.some((d) => /custom-tga-to-png-7741/i.test(d.name)), `download derived from uploaded custom TGA name (${saved.map(d => d.name).join(',')})`);
  }

  if (saved.length && saved[0].bytes > 0) {
    const dir = path.join(process.cwd(), '.scratch', 'downloads', t.slug);
    let buf = Buffer.alloc(0);
    let usedName = saved[0].name;
    try { buf = fs.readFileSync(path.join(dir, saved[0].name)); }
    catch {
      const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.png$/i.test(f)) : [];
      if (files.length) { usedName = files[files.length - 1]; buf = fs.readFileSync(path.join(dir, usedName)); }
      t.note(`fallback dl files: ${files.join(',')}`);
    }
    t.assert(buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47,
      `PNG signature 89 50 4E 47 in ${usedName} (${buf.length} bytes)`);
    const dims = pngDimensions(buf);
    t.note(`PNG IHDR dimensions: ${JSON.stringify(dims)}`);
    t.assert(!!dims, 'PNG IHDR dimensions parseable');
    if (dims) {
      t.assert(dims.w === 138 && dims.h === 84,
        `output dimensions ${dims.w}x${dims.h} match custom resize 138x84 (source 184x112, not sample/default)`);
    }
    // Decode in browser via canvas (ensure alpha preserved; canvas is transparent-backed)
    const decoded = await t.page.evaluate(async (b64data) => {
      const bytes = Uint8Array.from(atob(b64data), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: 'image/png' });
      const bmp = await createImageBitmap(blob);
      const c = document.createElement('canvas');
      c.width = bmp.width; c.height = bmp.height;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(bmp, 0, 0);
      const px = (x, y) => { const d = ctx.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2], d[3]]; };
      return { w: bmp.width, h: bmp.height, left: px(10, 42), mid: px(69, 42), right: px(125, 42) };
    }, buf.toString('base64')).catch((e) => ({ error: String(e).slice(0, 300) }));
    t.note(`decoded PNG: ${JSON.stringify(decoded)}`);
    if (decoded && decoded.left) {
      const [lr, lg, lb, la] = decoded.left;
      t.assert(la > 200 && lb > lr + 30 && lb > lg + 20, `left band opaque blue r=${lr} g=${lg} b=${lb} a=${la} (custom TGA left band)`);
      const [mr, mg, mb, ma] = decoded.mid;
      t.assert(ma > 200 && mr > mg + 40 && mr > mb + 60, `middle band opaque orange r=${mr} g=${mg} b=${mb} a=${ma} (custom TGA middle band)`);
      const [rr, rg, rb, ra] = decoded.right;
      t.assert(ra < 10, `right band transparent in PNG r=${rr} g=${rg} b=${rb} a=${ra} (custom TGA transparent band preserved)`);
    } else {
      t.assert(false, `browser decode of PNG failed: ${JSON.stringify(decoded)}`);
    }
  }

  await t.screenshot().catch(() => {});
}
