import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(/convert jpg to avif/i.test(h), `heading is "Convert JPG to AVIF" (got: ${h.trim()})`);

  const controls = await t.page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    const inputs = [...document.querySelectorAll('input')].map((i) => ({
      type: i.type, name: i.getAttribute('name') || '', id: i.id || '',
      accept: i.getAttribute('accept') || '', value: i.value, placeholder: i.getAttribute('placeholder') || '',
    }));
    const body = document.body.innerText || '';
    return { btns, inputs, hasJpgHint: /JPG \(/.test(body), hasAvif: /AVIF/.test(body) };
  }).catch((e) => ({ error: String(e) }));
  t.note(`controls: ${JSON.stringify(controls).slice(0, 1800)}`);
  t.assert((controls.inputs || []).some((i) => i.type === 'file' && /jpe?g|image/i.test(i.accept || '')), 'JPG file upload input present');
  t.assert(controls.hasJpgHint, 'page shows JPG (.jpg...) source hint');
  t.assert((controls.btns || []).some((b) => /convert jpg to avif/i.test(b)), 'Convert JPG to AVIF button present');

  const hasWidth = (controls.inputs || []).some((i) => i.name === 'width');
  const hasHeight = (controls.inputs || []).some((i) => i.name === 'height');
  const hasQuality = (controls.inputs || []).some((i) => i.name === 'quality');
  t.note(`fields width=${hasWidth} height=${hasHeight} quality=${hasQuality}`);

  // --- Generate a REAL custom JPG in-page (distinctive 274x161, text QA 9182) ---
  const W = 274, H = 161;
  // Custom output size if fields exist: half-ish but distinctive; else keep source
  const OUT_W = 137, OUT_H = 81;
  const jpgB64 = await t.page.evaluate(async ([W, H]) => {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#0e7c3e'); grad.addColorStop(1, '#2563eb');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 30px sans-serif';
    ctx.fillText('JPG QA 9182', 22, 82);
    ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(W - 38, H - 34, 20, 0, Math.PI * 2); ctx.fill();
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.92));
    const buf = await blob.arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  }, [W, H]);
  t.assert(!!jpgB64 && jpgB64.length > 1000, 'drew custom 274x161 JPEG in-page');
  const jpgName = 'custom-jpg-qa9182.jpg';
  const jpgPath = path.join(t.fixtures, jpgName);
  const jpgBuf = Buffer.from(jpgB64, 'base64');
  fs.writeFileSync(jpgPath, jpgBuf);
  t.assert(jpgBuf[0] === 0xff && jpgBuf[1] === 0xd8, `generated file is real JPEG magic + ${jpgBuf.length} bytes at ${jpgPath}`);
  t.note(`custom jpg: ${jpgPath} ${jpgBuf.length} bytes`);

  // --- Upload custom JPG (primary real use case, not Try sample) ---
  await t.uploadFirst([jpgPath]);
  await t.page.waitForTimeout(800);

  let recognized = false;
  for (let i = 0; i < 24; i++) {
    const state = await t.page.evaluate(() => {
      const txt = document.body.innerText || '';
      const btn = [...document.querySelectorAll('button')].find((b) => /convert jpg to avif/i.test(b.textContent || ''));
      return { hasName: txt.includes('custom-jpg-qa9182.jpg'), btnDisabled: btn ? btn.disabled : null, has274: /274/.test(txt) };
    }).catch(() => null);
    t.note(`after-upload poll ${i}: ${JSON.stringify(state)}`);
    if (state && state.hasName) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognized, 'uploaded custom JPG filename is shown/recognized');

  // --- Custom parameter change if fields exist ---
  let expectedW = W, expectedH = H;
  if (hasWidth && hasHeight) {
    try {
      await t.fill('width', String(OUT_W));
      await t.fill('height', String(OUT_H));
      const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
      const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
      t.note(`width/height set: ${wVal}/${hVal}`);
      t.assert(wVal === String(OUT_W) && hVal === String(OUT_H), `custom output size entered ${OUT_W}x${OUT_H} (got ${wVal}x${hVal})`);
      if (wVal === String(OUT_W) && hVal === String(OUT_H)) { expectedW = OUT_W; expectedH = OUT_H; }
    } catch (e) {
      t.note(`fill width/height failed: ${String(e).slice(0, 250)}`);
    }
  } else {
    t.note('no width/height fields on this tool; keeping source dimensions as custom differentiation');
  }
  if (hasQuality) {
    try {
      await t.fill('quality', '90');
      const qVal = await t.page.locator('input[name="quality"]').first().inputValue().catch(() => '');
      t.note(`quality set: ${qVal}`);
      t.assert(qVal === '90', `custom quality 90 entered (got "${qVal}")`);
    } catch (e) {
      t.note(`fill quality failed: ${String(e).slice(0, 250)}`);
    }
  }

  // --- Click primary Convert button like a customer ---
  let clicked = false;
  try {
    const btn = t.page.getByRole('button', { name: /convert jpg to avif/i }).first();
    await btn.waitFor({ state: 'visible', timeout: 10000 });
    for (let i = 0; i < 20; i++) { if (await btn.isEnabled().catch(() => false)) break; await t.page.waitForTimeout(400); }
    await btn.click({ timeout: 5000 });
    clicked = true;
  } catch (e) {
    t.note(`primary click failed: ${String(e).slice(0, 300)}`);
  }
  t.note(`primary Convert clicked: ${clicked}`);
  t.assert(clicked, 'clicked primary Convert JPG to AVIF button');

  // --- Poll until output reflects OUR custom conversion ---
  let settled = null;
  for (let i = 0; i < 120; i++) {
    const err = await t.errorText().catch(() => '');
    const out = await t.outputText().catch(() => '');
    const info = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || ''));
      const txt = document.body.innerText || '';
      return {
        dl: a ? { text: (a.textContent || '').trim().slice(0, 120), href: (a.getAttribute('href') || '').slice(0, 60), download: a.getAttribute('download') || '' } : null,
        mentionsAvif: /\.avif/i.test(txt),
        mentionsCustom: /custom-jpg-qa9182/i.test(txt),
        ready: /ready to download/i.test(txt),
        snippet: txt.slice(txt.indexOf('Your result') >= 0 ? txt.indexOf('Your result') : 0, (txt.indexOf('Your result') >= 0 ? txt.indexOf('Your result') : 0) + 300),
      };
    }).catch(() => null);
    if (err) { settled = { kind: 'error', error: err, out, info }; break; }
    if (info && info.dl && /\.avif/i.test(info.dl.download || '') && info.mentionsAvif) { settled = { kind: 'output', out, info }; break; }
    if (info && info.dl && info.ready) { settled = { kind: 'output', out, info }; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled: ${JSON.stringify(settled)}`);
  t.assert(settled && settled.kind === 'output', `produced output for custom JPG (kind=${settled && settled.kind})`);
  if (settled && settled.kind === 'error') { t.assert(false, `tool error: ${settled.error}`); return; }
  if (!settled || settled.kind !== 'output') {
    const errNow = await t.errorText().catch(() => '');
    t.assert(false, `no AVIF output after poll; err="${errNow}"`);
    return;
  }

  // Result text should mention our basename (custom-jpg-qa9182.avif) or expected dims
  const bodyAfter = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  const resultSnippetIdx = bodyAfter.indexOf('custom-jpg-qa9182.avif');
  t.note(`result mentions custom .avif: ${resultSnippetIdx >= 0}; body around: ${bodyAfter.slice(Math.max(0, resultSnippetIdx - 20), resultSnippetIdx + 200)}`);
  t.assert(resultSnippetIdx >= 0, 'result row shows custom-jpg-qa9182.avif derived from uploaded file');

  // --- Capture download like a customer ---
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${dlClicked}`);
  await t.page.waitForTimeout(1200);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (${saved.length})`);
  t.assert(dlClicked || saved.length > 0, 'download link was clickable / download captured');

  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
    t.assert(saved.some((d) => /\.avif$/i.test(d.name)), `download filename ends .avif (got ${saved.map((d) => d.name).join(',')})`);
    const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'jpg-to-avif');
    const avifEntry = saved.find((d) => /\.avif$/i.test(d.name)) || saved[0];
    const fpath = path.join(dlDir, avifEntry.name);
    if (fs.existsSync(fpath)) {
      const buf = fs.readFileSync(fpath);
      const ftyp = buf.length >= 12 ? buf.subarray(4, 8).toString('ascii') : '';
      const brand = buf.length >= 12 ? buf.subarray(8, 12).toString('ascii') : '';
      const compat = buf.length >= 12 ? buf.subarray(8, Math.min(40, buf.length)).toString('ascii') : '';
      t.note(`avif header: ftyp="${ftyp}" brand="${brand}" compat="${compat}" bytes=${buf.length} hex=${buf.subarray(0, 16).toString('hex')}`);
      t.assert(ftyp === 'ftyp', `AVIF ISOBMFF ftyp box present (got "${ftyp}")`);
      t.assert(/avif|avis|mif1|msf1|miaf/i.test(brand) || compat.includes('avif'), `AVIF brand present (got "${brand}")`);
      t.assert(buf.length > 100, `AVIF download >100 bytes (got ${buf.length})`);
      const idx = buf.indexOf(Buffer.from('ispe'));
      let dims = null;
      if (idx >= 0 && buf.length >= idx + 16) {
        dims = { w: buf.readUInt32BE(idx + 8), h: buf.readUInt32BE(idx + 12) };
      }
      t.note(`ispe dims: ${JSON.stringify(dims)} expected ${expectedW}x${expectedH}`);
      t.assert(dims && dims.w === expectedW && dims.h === expectedH, `AVIF dimensions match expected ${expectedW}x${expectedH} (got ${dims ? dims.w + 'x' + dims.h : 'none'})`);
    } else {
      t.assert(false, `downloaded file readable at ${fpath}`);
    }
  }
}
