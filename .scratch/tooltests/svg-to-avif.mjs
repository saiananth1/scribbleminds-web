import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/convert svg to avif/i.test(h), `heading is "Convert SVG to AVIF" (got: ${h})`);

  const controls = await t.page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    const inputs = [...document.querySelectorAll('input')].map((i) => ({
      type: i.type, name: i.getAttribute('name') || '', id: i.id || '',
      accept: i.getAttribute('accept') || '', value: i.value,
    }));
    const runBtn = document.querySelector('button[data-run]');
    const body = document.body.innerText || '';
    return { btns, inputs, runBtnText: runBtn ? (runBtn.textContent || '').trim() : '', hasQuality: /AVIF quality/.test(body) };
  }).catch((e) => ({ error: String(e) }));
  t.note(`controls: ${JSON.stringify(controls).slice(0, 1500)}`);
  t.assert((controls.inputs || []).some((i) => i.type === 'file' && /svg/i.test(i.accept || '')), 'SVG file upload input present');
  t.assert(/convert svg to avif/i.test(controls.runBtnText || '') || (controls.btns || []).some((b) => /convert svg to avif/i.test(b)), 'primary "Convert SVG to AVIF" button present');
  const hasQuality = await t.page.locator('input[name="quality"]').count();
  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  t.note(`fields quality=${hasQuality} width=${hasWidth} height=${hasHeight}`);
  t.assert(hasQuality > 0, 'AVIF quality field present');
  t.assert(hasWidth > 0 && hasHeight > 0, 'width and height fields present');

  // --- Generate a REAL custom SVG (own input, not Try sample, not bare fixture) ---
  // Distinctive 264x144 explicit size, purple bg, white rect, amber circle, teal bar.
  const W = 264, H = 144;
  const svgName = 'custom-svg-to-avif-qa7741.svg';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#7c3aed"/><rect x="18" y="18" width="90" height="52" fill="#ffffff"/><circle cx="190" cy="92" r="34" fill="#f59e0b"/><rect x="18" y="106" width="120" height="14" fill="#0ea5a4"/></svg>`;
  const svgPath = path.join(t.fixtures, svgName);
  fs.writeFileSync(svgPath, svg);
  t.assert(fs.existsSync(svgPath) && fs.readFileSync(svgPath, 'utf8').includes(`width="${W}"`), `generated real custom SVG ${W}x${H} at ${svgPath} (${svg.length} bytes)`);

  // --- Upload custom SVG (primary real use case) ---
  await t.uploadFirst([svgPath]);
  await t.page.waitForTimeout(800);
  let recognized = false;
  for (let i = 0; i < 20; i++) {
    const state = await t.page.evaluate((name) => {
      const txt = document.body.innerText || '';
      const btn = [...document.querySelectorAll('button')].find((b) => /convert svg to avif/i.test(b.textContent || ''));
      return { hasName: txt.includes(name), has264: /264/.test(txt), btnDisabled: btn ? btn.disabled : null };
    }, svgName).catch(() => null);
    t.note(`after-upload poll ${i}: ${JSON.stringify(state)}`);
    if (state && state.hasName) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognized, 'uploaded custom SVG filename is shown/recognized');

  // --- Custom options: quality 92 (non-default 85), resize 264x144 -> 198x108 (exact 0.75x) ---
  let expectedW = W, expectedH = H;
  try { await t.fill('quality', '92'); } catch (e) { t.note(`fill quality failed: ${String(e).slice(0, 200)}`); }
  const qVal = await t.page.locator('input[name="quality"]').first().inputValue().catch(() => '');
  t.note(`quality field value: ${qVal}`);
  t.assert(qVal === '92', `quality field set to 92 (got "${qVal}")`);

  try {
    await t.fill('width', '198');
    await t.fill('height', '108');
    const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
    const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
    t.note(`width/height after fill: ${wVal}/${hVal}`);
    if (wVal === '198' && hVal === '108') { expectedW = 198; expectedH = 108; }
    t.assert(wVal === '198' && hVal === '108', `custom resize entered 198x108 (got ${wVal}x${hVal})`);
  } catch (e) { t.note(`fill width/height failed: ${String(e).slice(0, 200)}`); }

  // --- Click primary action like a customer ---
  let clicked = false;
  try {
    const btn = t.page.getByRole('button', { name: /convert svg to avif/i }).first();
    await btn.waitFor({ state: 'visible', timeout: 10000 });
    for (let i = 0; i < 20; i++) { if (await btn.isEnabled().catch(() => false)) break; await t.page.waitForTimeout(400); }
    await btn.click({ timeout: 5000 });
    clicked = true;
  } catch (e) {
    t.note(`primary click failed: ${String(e).slice(0, 300)}`);
  }
  t.note(`primary Convert SVG to AVIF clicked: ${clicked}`);
  t.assert(clicked, 'clicked primary Convert SVG to AVIF button');

  // --- Poll until output reflects OUR custom SVG conversion (not placeholder/default) ---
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
      };
    }).catch(() => null);
    if (err) { settled = { kind: 'error', error: err, out, info }; break; }
    if (info && info.dl && info.mentionsAvif) { settled = { kind: 'output', out, info }; break; }
    if (t.downloads && t.downloads.length) { settled = { kind: 'output', out, info }; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled: ${JSON.stringify(settled)}`);
  t.assert(settled && settled.kind === 'output', `produced output for custom SVG (kind=${settled && settled.kind})`);
  if (settled && settled.kind === 'error') { t.assert(false, `tool error: ${settled.error}`); return; }

  const outText = (settled && settled.out) || '';
  t.note(`outputText: ${outText.slice(0, 400)}`);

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
    const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'svg-to-avif');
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
