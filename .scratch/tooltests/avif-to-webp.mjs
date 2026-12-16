import fs from 'node:fs';
import path from 'node:path';

async function pollForDownload(t, buttonRe, label, timeoutMs = 60000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const err = await t.errorText().catch(() => '');
    if (err) return { kind: 'error', error: err };
    const info = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || ''));
      return a ? { text: (a.textContent || '').trim().slice(0, 160), href: (a.getAttribute('href') || '').slice(0, 80), download: a.getAttribute('download') || '' } : null;
    }).catch(() => null);
    const out = await t.outputText().catch(() => '');
    if (info && (info.download || info.href.startsWith('blob:'))) {
      return { kind: 'output', info, out };
    }
    if (t.downloads && t.downloads.length) {
      // only counts if a download event already fired in this phase; caller handles baseline
      return { kind: 'output', info, out };
    }
    await t.page.waitForTimeout(500);
  }
  return { kind: 'timeout', out: await t.outputText().catch(() => '') };
}

export default async function run(t) {
  // ---------- Step 0: generate a REAL AVIF via the png-to-avif tool page ----------
  await t.page.goto('http://127.0.0.1:4361/image-tools/png-to-avif/', { timeout: 45000, waitUntil: 'domcontentloaded' });
  await t.page.waitForTimeout(800);
  const hGen = (await t.heading()) || '';
  t.note(`generator heading: ${hGen.trim()}`);
  t.assert(/convert png to avif/i.test(hGen), `generator heading is Convert PNG to AVIF (got: ${hGen.trim()})`);

  await t.uploadFirst(['sample2.png']); // 300x220 fixture, distinct from sample.png
  await t.page.waitForTimeout(800);

  let recognizedGen = false;
  for (let i = 0; i < 20; i++) {
    const has = await t.page.evaluate(() => /sample2\.png/i.test(document.body.innerText || '')).catch(() => false);
    if (has) { recognizedGen = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognizedGen, 'generator: uploaded sample2.png recognized');

  const genBtn = t.page.getByRole('button', { name: /convert png to avif/i }).first();
  let genClicked = false;
  try {
    for (let i = 0; i < 20; i++) { if (await genBtn.isEnabled().catch(() => false)) break; await t.page.waitForTimeout(400); }
    await genBtn.click({ timeout: 5000 });
    genClicked = true;
  } catch (e) {
    t.note(`generator click failed: ${String(e).slice(0, 300)}`);
  }
  t.assert(genClicked, 'generator: clicked Convert PNG to AVIF');

  const genSettled = await pollForDownload(t, /convert png to avif/i, 'png-to-avif', 60000);
  t.note(`generator settled: ${JSON.stringify(genSettled).slice(0, 500)}`);
  if (genSettled.kind === 'error') {
    t.assert(false, `generator tool error: ${genSettled.error}`);
    return;
  }
  t.assert(genSettled.kind === 'output', 'generator produced AVIF download/output');

  const genDlClicked = await t.clickDownloadLink().catch(() => false);
  await t.page.waitForTimeout(1200);
  const genSaved = await t.saveDownloads();
  t.note(`generator downloads: ${JSON.stringify(genSaved)} clicked=${genDlClicked}`);
  t.assert(genSaved.length > 0 && genSaved.some((d) => /\.avif$/i.test(d.name) && d.bytes > 0), 'generator AVIF download captured non-empty .avif');

  const avifEntry = genSaved.find((d) => /\.avif$/i.test(d.name)) || genSaved[0];
  if (!avifEntry) return;
  const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'avif-to-webp');
  const avifSrc = path.join(dlDir, avifEntry.name);
  if (!fs.existsSync(avifSrc)) {
    t.assert(false, `generated AVIF readable at ${avifSrc}`);
    return;
  }
  const avifBuf = fs.readFileSync(avifSrc);
  const ftyp = avifBuf.length >= 8 ? avifBuf.subarray(4, 8).toString() : '';
  const brand = avifBuf.length >= 12 ? avifBuf.subarray(8, 12).toString() : '';
  t.note(`generated AVIF: name=${avifEntry.name} bytes=${avifBuf.length} ftyp=${ftyp} brand=${brand}`);
  t.assert(ftyp === 'ftyp' && /avif|avis|mif1|msf1|miaf/i.test(brand), `generated file is real AVIF (ftyp=${ftyp} brand=${brand})`);
  t.assert(avifBuf.length > 200, `generated AVIF >200 bytes (got ${avifBuf.length})`);

  // ISPE dims should be sample2's 300x220
  const idx = avifBuf.indexOf(Buffer.from('ispe'));
  let genDims = null;
  if (idx >= 0 && avifBuf.length >= idx + 16) {
    genDims = { w: avifBuf.readUInt32BE(idx + 8), h: avifBuf.readUInt32BE(idx + 12) };
  }
  t.note(`generated AVIF ispe dims: ${JSON.stringify(genDims)}`);
  t.assert(genDims && genDims.w === 300 && genDims.h === 220, `generated AVIF is 300x220 sample2 (got ${genDims ? genDims.w + 'x' + genDims.h : 'none'})`);

  // Copy to a fixture path with a customer-like name for the main test
  const customAvifPath = path.join(t.fixtures, 'custom-avif-to-webp-qa.avif');
  fs.copyFileSync(avifSrc, customAvifPath);
  t.note(`custom AVIF input copied to ${customAvifPath}`);
  const dlBaseline = t.downloads.length;

  // ---------- Step 1: open avif-to-webp page and verify controls ----------
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(/convert avif to webp/i.test(h), `heading is "Convert AVIF to WebP" (got: ${h.trim()})`);

  const ctrl = await t.page.evaluate(() => ({
    fileAccept: document.querySelector('input[type="file"]')?.getAttribute('accept') || '',
    btnText: document.querySelector('button[data-run]')?.textContent?.trim() || '',
    hasW: !!document.querySelector('input[name="width"]'),
    hasH: !!document.querySelector('input[name="height"]'),
    hasQ: !!document.querySelector('input[name="quality"]'),
  })).catch(() => ({}));
  t.note(`controls: ${JSON.stringify(ctrl)}`);
  t.assert(/\.avif|image\/avif/i.test(ctrl.fileAccept || ''), `AVIF file picker present (accept=${ctrl.fileAccept})`);
  t.assert(/convert avif to webp/i.test(ctrl.btnText || ''), `primary "Convert AVIF to WebP" button present (got: ${ctrl.btnText})`);
  t.assert(ctrl.hasW && ctrl.hasH && ctrl.hasQ, `width/height/quality fields present (w=${ctrl.hasW} h=${ctrl.hasH} q=${ctrl.hasQ})`);

  // ---------- Step 2: PRIMARY custom use case — upload generated AVIF, custom 150x110 @ q82 ----------
  await t.uploadFirst([customAvifPath]);
  await t.page.waitForTimeout(800);

  let recognized = false;
  for (let i = 0; i < 20; i++) {
    const has = await t.page.evaluate(() => /custom-avif-to-webp-qa\.avif/i.test(document.body.innerText || '')).catch(() => false);
    if (has) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognized, 'uploaded custom AVIF filename shown/recognized');

  await t.fill('width', '150');
  await t.fill('height', '110');
  await t.fill('quality', '82');
  const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
  const qVal = await t.page.locator('input[name="quality"]').inputValue().catch(() => '');
  t.assert(wVal === '150' && hVal === '110' && qVal === '82', `custom options entered (width=${wVal} height=${hVal} quality=${qVal})`);

  // ---------- Step 3: run tool like a customer ----------
  let clicked = false;
  try {
    const btn = t.page.getByRole('button', { name: /convert avif to webp/i }).first();
    for (let i = 0; i < 20; i++) { if (await btn.isEnabled().catch(() => false)) break; await t.page.waitForTimeout(400); }
    await btn.click({ timeout: 5000 });
    clicked = true;
  } catch (e) {
    t.note(`primary click failed: ${String(e).slice(0, 300)}`);
  }
  t.assert(clicked, 'clicked primary Convert AVIF to WebP button');

  // Poll until output reflects OUR custom conversion (webp download link), not placeholder.
  let settled = null;
  for (let i = 0; i < 120; i++) {
    const err = await t.errorText().catch(() => '');
    const info = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || ''));
      const txt = document.body.innerText || '';
      return {
        dl: a ? { text: (a.textContent || '').trim().slice(0, 160), download: a.getAttribute('download') || '', href: (a.getAttribute('href') || '').slice(0, 60) } : null,
        mentionsWebp: /\.webp/i.test(txt),
        mentionsCustom: /custom-avif-to-webp-qa/i.test(txt),
        mentions150: /150/.test(txt),
      };
    }).catch(() => null);
    if (err) { settled = { kind: 'error', error: err, info }; break; }
    if (info && info.dl && (/\.webp/i.test(info.dl.download || '') || info.mentionsWebp)) { settled = { kind: 'output', out: await t.outputText().catch(() => ''), info }; break; }
    if (t.downloads && t.downloads.length > dlBaseline) { settled = { kind: 'output', out: await t.outputText().catch(() => ''), info }; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled: ${JSON.stringify(settled).slice(0, 600)}`);
  if (settled && settled.kind === 'error') {
    t.assert(false, `tool error: ${settled.error}`);
    return;
  }
  t.assert(settled && settled.kind === 'output', 'conversion produced WebP output/download (poll reflected custom input)');

  // ---------- Step 4: download and verify semantically ----------
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${dlClicked}`);
  await t.page.waitForTimeout(1200);
  const saved = await t.saveDownloads();
  t.note(`saved downloads (all): ${JSON.stringify(saved)}`);
  const webpEntries = saved.filter((d) => /\.webp$/i.test(d.name || ''));
  t.assert(webpEntries.length > 0, `WebP download captured (got ${saved.map((d) => d.name).join(',')})`);
  if (!webpEntries.length) return;

  const d = webpEntries[webpEntries.length - 1];
  t.assert(d.bytes > 500, `WebP download non-empty >500 bytes (${d.bytes} bytes, name=${d.name})`);
  t.assert(d.magic === 'webp', `download magic is webp/RIFF (got ${d.magic})`);

  const webpPath = path.join(dlDir, d.name);
  t.assert(fs.existsSync(webpPath), `WebP file readable at ${webpPath}`);
  if (fs.existsSync(webpPath)) {
    const buf = fs.readFileSync(webpPath);
    const riff = buf.subarray(0, 4).toString();
    const webpTag = buf.length >= 12 ? buf.subarray(8, 12).toString() : '';
    t.note(`webp header: RIFF=${riff} tag=${webpTag} bytes=${buf.length}`);
    t.assert(riff === 'RIFF' && webpTag === 'WEBP', `direct header check RIFF/WEBP (got ${riff}/${webpTag})`);

    // Decode in-page to verify custom 150x110 dimensions are honoured
    const b64 = buf.toString('base64');
    const dims = await t.page.evaluate(async (b64) => {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: 'image/webp' });
      const url = URL.createObjectURL(blob);
      try {
        const img = new Image();
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
        return { w: img.naturalWidth, h: img.naturalHeight };
      } finally { URL.revokeObjectURL(url); }
    }, b64).catch((e) => { t.note(`decode failed: ${String(e).slice(0, 200)}`); return null; });
    t.note(`decoded WebP dims: ${JSON.stringify(dims)}`);
    t.assert(!!dims, 'downloaded WebP decodes in browser (Image naturalWidth/Height)');
    if (dims) t.assert(dims.w === 150 && dims.h === 110, `output resized to custom 150x110 (got ${dims.w}x${dims.h})`);
  }
}
