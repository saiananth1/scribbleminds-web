import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/convert png to avif/i.test(h), `heading is "Convert PNG to AVIF" (got: ${h})`);

  const controls = await t.page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    const inputs = [...document.querySelectorAll('input')].map((i) => ({
      type: i.type, name: i.getAttribute('name') || '', id: i.id || '',
      accept: i.getAttribute('accept') || '', value: i.value,
    }));
    const runBtn = document.querySelector('button[data-run]');
    return { btns, inputs, runBtnText: runBtn ? (runBtn.textContent || '').trim() : '' };
  }).catch((e) => ({ error: String(e) }));
  t.note(`controls: ${JSON.stringify(controls).slice(0, 1500)}`);
  t.assert((controls.inputs || []).some((i) => i.type === 'file'), 'PNG file upload input present');
  t.assert(/convert png to avif/i.test(controls.runBtnText || ''), `primary "Convert PNG to AVIF" button present (got: "${controls.runBtnText}")`);
  const hasQuality = await t.page.locator('input[name="quality"]').count();
  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  t.note(`fields quality=${hasQuality} width=${hasWidth} height=${hasHeight}`);

  // --- Generate a REAL custom PNG (own input, not Try sample, not a bare fixture) ---
  // Distinctive dimensions 267x183, gradient + text + amber circle, via browser canvas.
  const W = 267, H = 183;
  const b64 = await t.page.evaluate(async ([w, h]) => {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#7c3aed'); grad.addColorStop(1, '#0ea5a4');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 30px sans-serif';
    ctx.fillText('QA7741', 22, 62);
    ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(w - 46, h - 42, 24, 0, Math.PI * 2); ctx.fill();
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    return await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  }, [W, H]);
  const pngBuf = Buffer.from(b64, 'base64');
  const pngName = 'custom-png-to-avif-qa7741.png';
  const pngPath = path.join(t.fixtures, pngName);
  fs.writeFileSync(pngPath, pngBuf);
  const pngW = pngBuf.length >= 24 ? pngBuf.readUInt32BE(16) : -1;
  const pngH = pngBuf.length >= 24 ? pngBuf.readUInt32BE(20) : -1;
  t.assert(pngBuf[0] === 0x89 && pngBuf[1] === 0x50 && pngBuf[2] === 0x4e && pngBuf[3] === 0x47, `generated real PNG magic at ${pngBuf.length} bytes`);
  t.assert(pngW === W && pngH === H, `generated PNG dimensions ${W}x${H} (got ${pngW}x${pngH})`);

  // --- Upload custom PNG (primary real use case) ---
  await t.uploadFirst([pngPath]);
  let recognized = false;
  for (let i = 0; i < 20; i++) {
    const state = await t.page.evaluate((name) => {
      const txt = document.body.innerText || '';
      return { hasName: txt.includes(name), has267: /267/.test(txt) };
    }, pngName).catch(() => null);
    t.note(`after-upload poll ${i}: ${JSON.stringify(state)}`);
    if (state && state.hasName) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognized, 'uploaded custom PNG filename is shown/recognized');

  // --- Custom options ---
  let expectedW = W, expectedH = H;
  if (hasQuality > 0) {
    try {
      await t.fill('quality', '92');
    } catch (e) { t.note(`fill quality failed: ${String(e).slice(0, 200)}`); }
    const qVal = await t.page.locator('input[name="quality"]').first().inputValue().catch(() => '');
    t.note(`quality field value: ${qVal}`);
    t.assert(qVal === '92', `quality field set to 92 (got "${qVal}")`);
  }
  if (hasWidth > 0 && hasHeight > 0) {
    try {
      await t.fill('width', '200');
      await t.fill('height', '137');
      const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
      const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
      t.note(`width/height after fill: ${wVal}/${hVal}`);
      if (wVal === '200' && hVal === '137') { expectedW = 200; expectedH = 137; }
      t.assert(wVal === '200' && hVal === '137', `custom resize entered 200x137 (got ${wVal}x${hVal})`);
    } catch (e) { t.note(`fill width/height failed: ${String(e).slice(0, 200)}`); }
  }

  // --- Click primary action like a customer ---
  let clicked = false;
  try {
    const btn = t.page.getByRole('button', { name: /convert png to avif/i }).first();
    await btn.waitFor({ state: 'visible', timeout: 10000 });
    for (let i = 0; i < 20; i++) { if (await btn.isEnabled().catch(() => false)) break; await t.page.waitForTimeout(400); }
    await btn.click({ timeout: 5000 });
    clicked = true;
  } catch (e) {
    t.note(`primary click failed: ${String(e).slice(0, 300)}`);
  }
  t.note(`primary Convert PNG to AVIF clicked: ${clicked}`);
  t.assert(clicked, 'clicked primary Convert PNG to AVIF button');

  // --- Poll until output reflects OUR custom PNG conversion (not placeholder) ---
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
  t.assert(settled && settled.kind === 'output', `produced output for custom PNG (kind=${settled && settled.kind})`);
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
    const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'png-to-avif');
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
