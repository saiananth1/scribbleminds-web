import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  // --- Generate a REAL custom uncompressed true-colour TGA (type 2, 32bpp, top-left origin) ---
  // 283x181, BGRA pixels top row first. Blue gradient, white band, amber circle.
  const W = 283, H = 181;
  const header = Buffer.alloc(18);
  header[0] = 0; // ID length
  header[1] = 0; // colour-map type
  header[2] = 2; // uncompressed true-colour image
  // colour-map origin/length/entry-size (3-7) = 0
  header.writeUInt16LE(0, 8);  // x-origin
  header.writeUInt16LE(0, 10); // y-origin
  header.writeUInt16LE(W, 12);
  header.writeUInt16LE(H, 14);
  header[16] = 32;   // bits per pixel
  header[17] = 0x28; // bit5 top-origin=1, low3 alpha bits=8

  const pixels = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = Math.round((x / W) * 255);
      let g = Math.round((y / H) * 180);
      let b = 200;
      if (y > 68 && y < 96 && x > 18 && x < 185) { r = 255; g = 255; b = 255; }
      const dx = x - 232, dy = y - 132;
      if (dx * dx + dy * dy < 26 * 26) { r = 245; g = 158; b = 11; }
      const off = (y * W + x) * 4;
      pixels[off] = b; pixels[off + 1] = g; pixels[off + 2] = r; pixels[off + 3] = 255; // BGRA
    }
  }
  const tga = Buffer.concat([header, pixels]);
  const tgaName = 'custom-tga-to-webp-qa7741.tga';
  const tgaPath = path.join(t.fixtures, tgaName);
  fs.writeFileSync(tgaPath, tga);

  // Semantic self-check of generated fixture before upload
  const hdrW = tga.readUInt16LE(12), hdrH = tga.readUInt16LE(14);
  t.assert(tga[2] === 2 && tga[16] === 32 && hdrW === W && hdrH === H && tga.length === 18 + W * H * 4,
    `generated real TGA type2 32bpp ${W}x${H}, ${tga.length} bytes at ${tgaPath}`);
  t.note(`TGA ${W}x${H} bytes=${tga.length} descriptor=0x${tga[17].toString(16)}`);

  // --- (1) Open page, verify heading/controls like a customer ---
  await t.goto();
  await t.page.waitForTimeout(800);
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/TGA\s+to\s+WebP/i.test(heading), `heading is TGA to WebP: "${heading}"`);

  const controls = await t.page.evaluate(() => {
    const inputs = [...document.querySelectorAll('input')].map((i) => ({
      type: i.type, name: i.getAttribute('name') || '', id: i.id || '',
      accept: i.getAttribute('accept') || '',
    }));
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    return { inputs, btns, body: (document.body.innerText || '').slice(0, 2000) };
  }).catch((e) => ({ error: String(e) }));
  t.note(`controls: ${JSON.stringify(controls).slice(0, 1800)}`);
  t.assert((controls.inputs || []).some((i) => i.type === 'file' && /tga/i.test(i.accept || '')), 'TGA file upload input present');
  t.assert((controls.inputs || []).some((i) => i.name === 'width'), 'Width field present (name=width)');
  t.assert((controls.inputs || []).some((i) => i.name === 'height'), 'Height field present (name=height)');
  const hasQuality = (controls.inputs || []).some((i) => i.name === 'quality');
  t.assert(hasQuality, 'WebP quality field present (name=quality)');
  t.assert((controls.btns || []).some((b) => /convert tga to webp/i.test(b)), 'Convert TGA to WebP button present');

  // --- (2) Upload MY custom TGA (primary real use case, not just Try sample) ---
  await t.uploadFirst([tgaPath]);
  await t.page.waitForTimeout(800);

  let recognized = false;
  for (let i = 0; i < 20; i++) {
    const hasName = await t.page.evaluate((n) => (document.body.innerText || '').includes(n), tgaName).catch(() => false);
    if (hasName) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`recognized custom TGA filename: ${recognized}`);
  t.assert(recognized, 'uploaded custom TGA filename is shown/recognized');

  // Custom option: quality 82 (non-default), width/height left blank to preserve 283x181
  if (hasQuality) {
    try { await t.fill('quality', '82'); } catch (e) { t.note(`fill quality failed: ${String(e).slice(0, 200)}`); }
    const qVal = await t.page.locator('input[name="quality"]').first().inputValue().catch(() => '');
    t.note(`quality field value: ${qVal}`);
    t.assert(qVal === '82', `quality field set to custom value 82 (got "${qVal}")`);
  }

  // --- (3) Click primary Convert button like a customer ---
  let clicked = false;
  try {
    const btn = t.page.getByRole('button', { name: /convert tga to webp/i }).first();
    await btn.waitFor({ state: 'visible', timeout: 10000 });
    for (let i = 0; i < 20; i++) { if (await btn.isEnabled().catch(() => false)) break; await t.page.waitForTimeout(400); }
    await btn.click({ timeout: 5000 });
    clicked = true;
  } catch (e) {
    t.note(`primary click via getByRole failed: ${String(e).slice(0, 300)}`);
    try { await t.clickButton(/Convert TGA to WebP/i); clicked = true; } catch (e2) { t.note(`clickButton fallback failed: ${String(e2).slice(0, 200)}`); }
  }
  t.note(`primary Convert clicked: ${clicked}`);
  t.assert(clicked, 'clicked primary Convert TGA to WebP button');

  // Poll until download link reflects OUR conversion (avoid waitSettled placeholder false-positive)
  let settled = null;
  for (let i = 0; i < 120; i++) {
    const err = await t.errorText().catch(() => '');
    const out = await t.outputText().catch(() => '');
    const info = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || ''));
      const txt = document.body.innerText || '';
      return {
        dl: a ? { text: (a.textContent || '').trim().slice(0, 160), href: (a.getAttribute('href') || '').slice(0, 60), download: a.getAttribute('download') || '' } : null,
        mentionsWebp: /\.webp/i.test(txt),
      };
    }).catch(() => null);
    if (err) { settled = { kind: 'error', error: err, out, info }; break; }
    if (info && info.dl && (info.dl.href.startsWith('blob:') || info.dl.download) && info.mentionsWebp) { settled = { kind: 'output', out, info }; break; }
    if (t.downloads && t.downloads.length) { settled = { kind: 'output', out, info }; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled: ${JSON.stringify(settled)?.slice(0, 600)}`);
  t.assert(settled && settled.kind === 'output', `produced output for custom TGA (kind=${settled && settled.kind})`);
  if (settled && settled.kind === 'error') { t.assert(false, `tool error: ${settled.error}`); return; }
  t.note(`outputText: ${((settled && settled.out) || '').slice(0, 400)}`);

  // --- (4) Capture download like a customer + semantic verification ---
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${dlClicked}`);
  await t.page.waitForTimeout(1500);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (${saved.length})`);
  t.assert(saved.some((d) => /\.webp$/i.test(d.name)), `download filename ends .webp (got ${saved.map((d) => d.name).join(',')})`);

  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
    t.assert(saved.some((d) => d.magic === 'webp'), `download magic is webp (RIFF/WEBP) (got ${saved.map((d) => d.magic).join(',')})`);
    const webpEntry = saved.find((d) => /\.webp$/i.test(d.name)) || saved[0];
    const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'tga-to-webp');
    const fpath = path.join(dlDir, webpEntry.name);
    t.assert(fs.existsSync(fpath), `downloaded file readable at ${fpath}`);
    if (fs.existsSync(fpath)) {
      const buf = fs.readFileSync(fpath);
      const riff = buf.length >= 12 ? buf.subarray(0, 4).toString() : '';
      const webpTag = buf.length >= 12 ? buf.subarray(8, 12).toString() : '';
      t.note(`webp header: RIFF="${riff}" tag="${webpTag}" bytes=${buf.length}`);
      t.assert(riff === 'RIFF' && webpTag === 'WEBP', `WebP RIFF/WEBP magic present (got "${riff}"/"${webpTag}")`);
      t.assert(buf.length > 500, `WebP download >500 bytes (got ${buf.length})`);
      t.assert(buf.length < tga.length, `WebP (${buf.length}B) smaller than source TGA (${tga.length}B)`);

      const dims = await t.page.evaluate(async (b64data) => {
        const bytes = Uint8Array.from(atob(b64data), (c) => c.charCodeAt(0));
        const blob = new Blob([bytes], { type: 'image/webp' });
        const img = await createImageBitmap(blob);
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const tl = ctx.getImageData(8, 8, 1, 1).data;
        const band = ctx.getImageData(100, 82, 1, 1).data;
        const circ = ctx.getImageData(232, 132, 1, 1).data;
        return { w: img.width, h: img.height, tl: [tl[0], tl[1], tl[2]], band: [band[0], band[1], band[2]], circ: [circ[0], circ[1], circ[2]] };
      }, buf.toString('base64')).catch((e) => ({ error: String(e).slice(0, 300) }));
      t.note(`decoded WebP: ${JSON.stringify(dims)}`);
      t.assert(dims && dims.w === W && dims.h === H, `output dimensions ${dims?.w}x${dims?.h} match custom TGA ${W}x${H}`);
      if (dims && dims.tl) {
        const [r, g, b] = dims.tl;
        t.assert(b > r + 50 && b > 120, `top-left pixel blue-ish r=${r} g=${g} b=${b} (custom gradient preserved)`);
      }
      if (dims && dims.band) {
        const [r, g, b] = dims.band;
        t.assert(r > 200 && g > 200 && b > 200, `white band pixel r=${r} g=${g} b=${b} (custom drawing preserved)`);
      }
      if (dims && dims.circ) {
        const [r, g, b] = dims.circ;
        t.assert(r > 180 && g > 90 && g < 210 && b < 80, `amber circle pixel r=${r} g=${g} b=${b} (custom drawing preserved)`);
      }
    }
  }
  await t.screenshot().catch(() => {});
}
