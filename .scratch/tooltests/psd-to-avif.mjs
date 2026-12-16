import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(/convert psd to avif/i.test(h), `heading is "Convert PSD to AVIF" (got: ${h.trim()})`);

  const controls = await t.page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    const inputs = [...document.querySelectorAll('input')].map((i) => ({
      type: i.type, name: i.getAttribute('name') || '', accept: i.getAttribute('accept') || '',
    }));
    const body = document.body.innerText || '';
    return { btns, inputs, hasPsdHint: /PSD \(/.test(body), hasAvif: /AVIF/.test(body) };
  }).catch((e) => ({ error: String(e) }));
  t.note(`controls: ${JSON.stringify(controls).slice(0, 1800)}`);
  t.assert((controls.inputs || []).some((i) => i.type === 'file' && /\.psd|photoshop/i.test(i.accept || '')), 'PSD file upload input present');
  t.assert(controls.hasPsdHint, 'page shows PSD source hint');
  t.assert(controls.hasAvif, 'page mentions AVIF target');

  // --- Custom realistic PSD input: real fixture copies under distinctive name ---
  // Tool has no width/height/quality fields (fixed 85, original dims per audit),
  // so differentiation is the distinctive source filename -> output filename.
  const srcPsd = path.join(process.cwd(), 'tests/fixtures/image-tools/layers.psd');
  const customName = 'custom-psd-qa9182.psd';
  const customPath = path.join(t.fixtures, customName);
  t.assert(fs.existsSync(srcPsd), `real PSD fixture exists at ${srcPsd}`);
  if (!fs.existsSync(srcPsd)) return;
  fs.copyFileSync(srcPsd, customPath);
  const psdBuf = fs.readFileSync(customPath);
  const magic = psdBuf.subarray(0, 4).toString('ascii');
  // PSD header: channels u16BE at 12, height u32BE at 14, width u32BE at 18
  const psdH = psdBuf.readUInt32BE(14);
  const psdW = psdBuf.readUInt32BE(18);
  t.note(`custom psd: ${customPath} ${psdBuf.length}B magic=${magic} header ${psdW}x${psdH}`);
  t.assert(magic === '8BPS', `custom input is real PSD (8BPS magic, got "${magic}")`);
  t.assert(psdBuf.length === 908, `custom PSD is the 908-byte fixture copy (got ${psdBuf.length})`);
  t.assert(psdW === 48 && psdH === 24, `PSD header dimensions 48x24 (got ${psdW}x${psdH})`);

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(800);

  let recognized = false;
  for (let i = 0; i < 24; i++) {
    const state = await t.page.evaluate((name) => {
      const txt = document.body.innerText || '';
      const btn = [...document.querySelectorAll('button')].find((b) => /convert psd to avif/i.test(b.textContent || ''));
      return { hasName: txt.includes(name), btnPresent: !!btn, btnDisabled: btn ? btn.disabled : null };
    }, customName).catch(() => null);
    t.note(`after-upload poll ${i}: ${JSON.stringify(state)}`);
    if (state && state.hasName) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognized, 'uploaded custom PSD filename is shown/recognized');

  // --- Custom parameter change: resize to 24x12 at quality 90 (fields present) ---
  let expectedW = 48, expectedH = 24;
  const hasWidth = (controls.inputs || []).some((i) => i.name === 'width');
  const hasHeight = (controls.inputs || []).some((i) => i.name === 'height');
  const hasQuality = (controls.inputs || []).some((i) => i.name === 'quality');
  t.note(`fields width=${hasWidth} height=${hasHeight} quality=${hasQuality}`);
  if (hasWidth && hasHeight) {
    try {
      await t.fill('width', '24');
      await t.fill('height', '12');
      const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
      const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
      t.note(`width/height set: ${wVal}/${hVal}`);
      t.assert(wVal === '24' && hVal === '12', `custom output size entered 24x12 (got ${wVal}x${hVal})`);
      if (wVal === '24' && hVal === '12') { expectedW = 24; expectedH = 12; }
    } catch (e) { t.note(`fill width/height failed: ${String(e).slice(0, 250)}`); }
  }
  if (hasQuality) {
    try {
      await t.fill('quality', '90');
      const qVal = await t.page.locator('input[name="quality"]').first().inputValue().catch(() => '');
      t.note(`quality set: ${qVal}`);
      t.assert(qVal === '90', `custom quality 90 entered (got "${qVal}")`);
    } catch (e) { t.note(`fill quality failed: ${String(e).slice(0, 250)}`); }
  }

  // --- Click primary Convert button like a customer ---
  let clicked = false;
  try {
    const btn = t.page.getByRole('button', { name: /convert psd to avif/i }).first();
    await btn.waitFor({ state: 'visible', timeout: 10000 });
    for (let i = 0; i < 20; i++) { if (await btn.isEnabled().catch(() => false)) break; await t.page.waitForTimeout(400); }
    await btn.click({ timeout: 5000 });
    clicked = true;
  } catch (e) {
    t.note(`primary click failed: ${String(e).slice(0, 300)}`);
  }
  t.note(`primary Convert clicked: ${clicked}`);
  t.assert(clicked, 'clicked primary Convert PSD to AVIF button');

  // --- Poll until output reflects OUR custom conversion (not placeholder) ---
  let settled = null;
  for (let i = 0; i < 90; i++) {
    const err = await t.errorText().catch(() => '');
    const info = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || ''));
      const txt = document.body.innerText || '';
      const idx = txt.indexOf('Your result');
      return {
        dl: a ? { text: (a.textContent || '').trim().slice(0, 120), href: (a.getAttribute('href') || '').slice(0, 60), download: a.getAttribute('download') || '' } : null,
        mentionsCustomAvif: /custom-psd-qa9182\.avif/i.test(txt),
        mentions48x24: /48\s*[×x]\s*24/.test(txt.slice(idx >= 0 ? idx : 0)),
        ready: /ready to download/i.test(txt),
        snippet: txt.slice(idx >= 0 ? idx : 0, (idx >= 0 ? idx : 0) + 300),
      };
    }).catch(() => null);
    if (err) { settled = { kind: 'error', error: err, info }; break; }
    if (info && info.mentionsCustomAvif && info.dl) { settled = { kind: 'output', info }; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled: ${JSON.stringify(settled)}`);
  t.assert(settled && settled.kind === 'output', `produced output for custom PSD (kind=${settled && settled.kind})`);
  if (settled && settled.kind === 'error') { t.assert(false, `tool error: ${settled.error}`); return; }
  if (!settled || settled.kind !== 'output') {
    const errNow = await t.errorText().catch(() => '');
    t.assert(false, `no AVIF output after poll; err="${errNow}"`);
    return;
  }

  const bodyAfter = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  const idxRes = bodyAfter.indexOf('custom-psd-qa9182.avif');
  t.note(`result around custom avif: ${bodyAfter.slice(Math.max(0, idxRes - 20), idxRes + 220)}`);
  t.assert(idxRes >= 0, 'result row shows custom-psd-qa9182.avif derived from uploaded file');
  const dimRe = new RegExp(`${expectedW}\\s*[×x]\\s*${expectedH}`);
  t.assert(dimRe.test(bodyAfter.slice(idxRes >= 0 ? idxRes : 0, (idxRes >= 0 ? idxRes : 0) + 200)), `result caption shows ${expectedW}x${expectedH} dimensions`);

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
    const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'psd-to-avif');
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
