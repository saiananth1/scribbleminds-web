import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/convert tga to avif/i.test(h) || /tga\s*to\s*avif/i.test(h), `heading is Convert TGA to AVIF (got: ${h})`);

  const controls = await t.page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    const inputs = [...document.querySelectorAll('input')].map((i) => ({
      type: i.type, name: i.getAttribute('name') || '', id: i.id || '',
      accept: i.getAttribute('accept') || '', value: i.value,
    }));
    const runBtn = document.querySelector('button[data-run]');
    const body = document.body.innerText || '';
    return { btns, inputs, runBtnText: runBtn ? (runBtn.textContent || '').trim() : '', hasTgaHint: /TGA/.test(body) };
  }).catch((e) => ({ error: String(e) }));
  t.note(`controls: ${JSON.stringify(controls).slice(0, 1500)}`);
  t.assert((controls.inputs || []).some((i) => i.type === 'file'), 'TGA file upload input present');
  t.assert((controls.inputs || []).some((i) => i.type === 'file' && /\.tga/i.test(i.accept || '')), 'file input accepts .tga');
  t.assert(/convert tga to avif/i.test(controls.runBtnText || '') || (controls.btns || []).some((b) => /convert tga to avif/i.test(b)), `primary Convert TGA to AVIF button present (got: "${controls.runBtnText}")`);
  const hasQuality = await t.page.locator('input[name="quality"]').count();
  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  t.note(`fields quality=${hasQuality} width=${hasWidth} height=${hasHeight}`);

  // --- Generate a REAL custom TGA (own input, not Try sample) ---
  // 251x167, 32-bit uncompressed true-color (type 2), BGRA, top-left origin (desc 0x28=8 alpha bits + bit5)
  const W = 251, H = 167;
  const header = Buffer.alloc(18);
  header[0] = 0; // id length
  header[1] = 0; // colour map type
  header[2] = 2; // uncompressed true-colour
  header.writeUInt16LE(0, 3);
  header.writeUInt16LE(0, 5);
  header[7] = 0;
  header.writeInt16LE(0, 8);
  header.writeInt16LE(0, 10);
  header.writeUInt16LE(W, 12);
  header.writeUInt16LE(H, 14);
  header[16] = 32; // bpp
  header[17] = 0x28; // 8 alpha bits, top-left origin
  const pixels = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = Math.round((x / W) * 255);
      let g = Math.round((y / H) * 200);
      let b = Math.round(180 - (x / W) * 120);
      let a = 255;
      if (y > 55 && y < 95 && x > 30 && x < 200) { r = 255; g = 255; b = 255; }
      const dx = x - 175, dy = y - 115;
      if (dx * dx + dy * dy < 28 * 28) { r = 245; g = 158; b = 11; }
      if (x < 25 && y < 25) { a = 0; } // transparent corner proves alpha path
      const off = (y * W + x) * 4;
      pixels[off] = b; pixels[off + 1] = g; pixels[off + 2] = r; pixels[off + 3] = a; // BGRA
    }
  }
  const tgaBuf = Buffer.concat([header, pixels]);
  const tgaName = 'custom-tga-to-avif.tga';
  const tgaPath = path.join(t.fixtures, tgaName);
  fs.writeFileSync(tgaPath, tgaBuf);
  const tgaW = tgaBuf.readUInt16LE(12);
  const tgaH = tgaBuf.readUInt16LE(14);
  t.assert(tgaBuf[2] === 2 && tgaBuf[16] === 32 && tgaBuf.length === 18 + W * H * 4, `generated real TGA ${W}x${H} 32-bit type2, ${tgaBuf.length} bytes at ${tgaPath}`);
  t.assert(tgaW === W && tgaH === H, `generated TGA header dimensions ${W}x${H} (got ${tgaW}x${tgaH})`);

  // Reference repo fixture also exists / parseable (informational, custom input above is primary)
  const fixturePath = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/red-and-transparent.tga';
  if (fs.existsSync(fixturePath)) {
    const fb = fs.readFileSync(fixturePath);
    t.note(`repo fixture ${fixturePath} ${fb.length} bytes type=${fb[2]} bpp=${fb[16]} ${fb.readUInt16LE(12)}x${fb.readUInt16LE(14)}`);
  }

  // --- Upload custom TGA (primary real use case) ---
  await t.uploadFirst([tgaPath]);
  let recognized = false;
  for (let i = 0; i < 20; i++) {
    const state = await t.page.evaluate((name) => {
      const txt = document.body.innerText || '';
      return { hasName: txt.includes(name), has251: /251/.test(txt) };
    }, tgaName).catch(() => null);
    t.note(`after-upload poll ${i}: ${JSON.stringify(state)}`);
    if (state && state.hasName) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognized, 'uploaded custom TGA filename is shown/recognized');

  // --- Custom options ---
  let expectedW = W, expectedH = H;
  if (hasQuality > 0) {
    try { await t.fill('quality', '92'); } catch (e) { t.note(`fill quality failed: ${String(e).slice(0, 200)}`); }
    const qVal = await t.page.locator('input[name="quality"]').first().inputValue().catch(() => '');
    t.note(`quality field value: ${qVal}`);
    t.assert(qVal === '92', `quality field set to 92 (got "${qVal}")`);
  }
  if (hasWidth > 0 && hasHeight > 0) {
    try {
      await t.fill('width', '200');
      await t.fill('height', '133');
      const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
      const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
      t.note(`width/height after fill: ${wVal}/${hVal}`);
      if (wVal === '200' && hVal === '133') { expectedW = 200; expectedH = 133; }
      t.assert(wVal === '200' && hVal === '133', `custom resize entered 200x133 (got ${wVal}x${hVal})`);
    } catch (e) { t.note(`fill width/height failed: ${String(e).slice(0, 200)}`); }
  }

  // --- Click primary action like a customer ---
  let clicked = false;
  try {
    const btn = t.page.getByRole('button', { name: /convert tga to avif/i }).first();
    await btn.waitFor({ state: 'visible', timeout: 10000 });
    for (let i = 0; i < 20; i++) { if (await btn.isEnabled().catch(() => false)) break; await t.page.waitForTimeout(400); }
    await btn.click({ timeout: 5000 });
    clicked = true;
  } catch (e) { t.note(`primary click failed: ${String(e).slice(0, 300)}`); }
  t.note(`primary Convert TGA to AVIF clicked: ${clicked}`);
  t.assert(clicked, 'clicked primary Convert TGA to AVIF button');

  // --- Poll until output reflects OUR custom TGA conversion (not placeholder) ---
  let settled = null;
  for (let i = 0; i < 120; i++) {
    const err = await t.errorText().catch(() => '');
    const out = await t.outputText().catch(() => '');
    const info = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      const a = anchors.find((x) => /download/i.test(x.textContent || ''));
      const txt = document.body.innerText || '';
      return {
        dl: a ? { text: (a.textContent || '').trim().slice(0, 140), href: (a.getAttribute('href') || '').slice(0, 60), download: a.getAttribute('download') || '' } : null,
        mentionsAvif: /\.avif/i.test(txt),
        mentionsCustom: /custom-tga-to-avif/i.test(txt),
      };
    }).catch(() => null);
    if (err) { settled = { kind: 'error', error: err, out, info }; break; }
    if (info && info.dl && info.mentionsAvif) { settled = { kind: 'output', out, info }; break; }
    if (t.downloads && t.downloads.length) { settled = { kind: 'output', out, info }; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled: ${JSON.stringify(settled)}`);
  t.assert(settled && settled.kind === 'output', `produced output for custom TGA (kind=${settled && settled.kind})`);
  if (settled && settled.kind === 'error') { t.assert(false, `tool error: ${settled.error}`); return; }

  // --- Capture download like a customer ---
  let dlClicked = false;
  for (let i = 0; i < 20 && !dlClicked; i++) {
    dlClicked = await t.clickDownloadLink().catch(() => false);
    if (!dlClicked) await t.page.waitForTimeout(800);
  }
  t.note(`download link clicked: ${dlClicked}`);
  await t.page.waitForTimeout(1200);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (${saved.length})`);
  t.assert(dlClicked || saved.length > 0, 'download link was clickable / download captured');

  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
    t.assert(saved.some((d) => /\.avif$/i.test(d.name)), `download filename ends .avif (got ${saved.map((d) => d.name).join(',')})`);
    const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'tga-to-avif');
    const avifEntry = saved.find((d) => /\.avif$/i.test(d.name)) || saved[0];
    const fpath = path.join(dlDir, avifEntry.name);
    if (fs.existsSync(fpath)) {
      const buf = fs.readFileSync(fpath);
      const ftyp = buf.length >= 12 ? buf.subarray(4, 8).toString() : '';
      const brands = [];
      if (ftyp === 'ftyp' && buf.length >= 8) {
        const boxSize = Math.min(buf.readUInt32BE(0), buf.length);
        for (let o = 8; o + 4 <= boxSize; o += 4) brands.push(buf.subarray(o, o + 4).toString());
      }
      t.note(`avif header: ftyp="${ftyp}" brands=${JSON.stringify(brands)} bytes=${buf.length} hex=${buf.subarray(0, 16).toString('hex')}`);
      t.assert(ftyp === 'ftyp', `AVIF ISOBMFF ftyp box present (got "${ftyp}")`);
      t.assert(brands.some((b) => /avif|avis|mif1|msf1|miaf/i.test(b)), `AVIF brand present (brands=${JSON.stringify(brands)})`);
      t.assert(buf.length > 200, `AVIF download >200 bytes (got ${buf.length})`);
      const idx = buf.indexOf(Buffer.from('ispe'));
      let dims = null;
      if (idx >= 0 && buf.length >= idx + 16) dims = { w: buf.readUInt32BE(idx + 8), h: buf.readUInt32BE(idx + 12) };
      t.note(`ispe dims: ${JSON.stringify(dims)} expected ${expectedW}x${expectedH}`);
      t.assert(dims && dims.w === expectedW && dims.h === expectedH, `AVIF dimensions match expected ${expectedW}x${expectedH} (got ${dims ? dims.w + 'x' + dims.h : 'none'})`);
    } else {
      t.assert(false, `downloaded file readable at ${fpath}`);
    }
  }
}
