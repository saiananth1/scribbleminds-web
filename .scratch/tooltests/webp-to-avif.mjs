import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/convert webp to avif/i.test(h), `heading is "Convert WebP to AVIF" (got: ${h})`);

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
  t.assert((controls.inputs || []).some((i) => i.type === 'file' && /webp/i.test(i.accept || '')), 'WebP file upload input present (accept .webp)');
  t.assert(/convert webp to avif/i.test(controls.runBtnText || ''), `primary "Convert WebP to AVIF" button present (got: "${controls.runBtnText}")`);
  const hasQuality = await t.page.locator('input[name="quality"]').count();
  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  t.note(`fields quality=${hasQuality} width=${hasWidth} height=${hasHeight}`);

  // --- Generate a REAL custom WebP (own input, not Try sample, not bare fixture) ---
  // Distinctive dimensions 317x211, purple->cyan gradient + "QA7741" text + amber circle, via canvas.
  const W = 317, H = 211;
  const b64 = await t.page.evaluate(async ([w, h]) => {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#7c3aed'); grad.addColorStop(1, '#06b6d4');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 34px sans-serif';
    ctx.fillText('QA7741', 28, 78);
    ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(w - 52, h - 44, 26, 0, Math.PI * 2); ctx.fill();
    // add a semi-transparent patch to exercise alpha path as well
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(18, h - 34, 90, 18);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.92));
    if (!blob) return '';
    return await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  }, [W, H]).catch((e) => { t.note(`canvas webp gen error: ${String(e).slice(0, 300)}`); return ''; });

  t.assert(!!b64, 'generated custom WebP base64 from canvas (browser webp encoder)');
  if (!b64) return;
  const webpBuf = Buffer.from(b64, 'base64');
  const webpName = 'custom-webp-to-avif-qa7741.webp';
  const webpPath = path.join(t.fixtures, webpName);
  fs.writeFileSync(webpPath, webpBuf);
  const isWebp = webpBuf.length > 12 && webpBuf.subarray(0, 4).toString() === 'RIFF' && webpBuf.subarray(8, 12).toString() === 'WEBP';
  t.assert(isWebp, `custom input is real WebP (RIFF/WEBP, ${webpBuf.length} bytes) at ${webpPath}`);
  t.assert(webpBuf.length > 500, `custom WebP non-empty (${webpBuf.length} bytes)`);
  if (!isWebp) return;

  // --- Upload custom WebP (primary real use case) ---
  await t.uploadFirst([webpPath]);
  let recognized = false;
  for (let i = 0; i < 20; i++) {
    const state = await t.page.evaluate((name) => {
      const txt = document.body.innerText || '';
      return { hasName: txt.includes(name) };
    }, webpName).catch(() => null);
    t.note(`after-upload poll ${i}: ${JSON.stringify(state)}`);
    if (state && state.hasName) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognized, 'uploaded custom WebP filename is shown/recognized');

  // --- Custom options (if present, like a customer tweaking settings) ---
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
      await t.fill('height', '133');
      const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
      const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
      t.note(`width/height after fill: ${wVal}/${hVal}`);
      if (wVal === '200' && hVal === '133') { expectedW = 200; expectedH = 133; }
      t.assert(wVal === '200' && hVal === '133', `custom resize entered 200x133 (got ${wVal}x${hVal})`);
    } catch (e) { t.note(`fill width/height failed: ${String(e).slice(0, 200)}`); }
  } else {
    t.note(`no width/height fields; expecting original ${W}x${H} preserved`);
  }

  // --- Click primary action like a customer ---
  let clicked = false;
  try {
    const btn = t.page.getByRole('button', { name: /convert webp to avif/i }).first();
    await btn.waitFor({ state: 'visible', timeout: 10000 });
    for (let i = 0; i < 20; i++) { if (await btn.isEnabled().catch(() => false)) break; await t.page.waitForTimeout(400); }
    await btn.click({ timeout: 5000 });
    clicked = true;
  } catch (e) {
    t.note(`primary click failed: ${String(e).slice(0, 300)}`);
  }
  t.note(`primary Convert WebP to AVIF clicked: ${clicked}`);
  t.assert(clicked, 'clicked primary Convert WebP to AVIF button');

  // --- Poll until output reflects OUR custom WebP conversion (not placeholder) ---
  // Require a download anchor whose download attr / href or text mentions our .avif name, or page text mentions it.
  let settled = null;
  const expectedAvifName = 'custom-webp-to-avif-qa7741.avif';
  for (let i = 0; i < 120; i++) {
    const err = await t.errorText().catch(() => '');
    const out = await t.outputText().catch(() => '');
    const info = await t.page.evaluate((expName) => {
      const anchors = [...document.querySelectorAll('a')];
      const a = anchors.find((x) => /download/i.test(x.textContent || '') || (x.getAttribute('download') || '').toLowerCase().endsWith('.avif'));
      const txt = document.body.innerText || '';
      return {
        dl: a ? { text: (a.textContent || '').trim().slice(0, 140), href: (a.getAttribute('href') || '').slice(0, 80), download: a.getAttribute('download') || '' } : null,
        mentionsAvif: /\.avif/i.test(txt),
        mentionsOurFile: txt.includes(expName) || ((a && (a.getAttribute('download') || '').includes(expName))),
        bodySnippet: txt.slice(0, 600),
      };
    }, expectedAvifName).catch(() => null);
    t.note(`poll ${i}: err=${err ? err.slice(0,120) : ''} info=${JSON.stringify(info).slice(0,500)}`);
    if (err) { settled = { kind: 'error', error: err, out, info }; break; }
    if (info && info.dl && info.mentionsOurFile) { settled = { kind: 'output', out, info }; break; }
    if (info && info.dl && info.mentionsAvif) { settled = { kind: 'output', out, info }; break; }
    if (t.downloads && t.downloads.length) { settled = { kind: 'output', out, info }; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled: ${JSON.stringify(settled)}`);
  t.assert(settled && settled.kind === 'output', `produced output for custom WebP (kind=${settled && settled.kind})`);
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
    const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'webp-to-avif');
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
      // Semantic check: NOT a WebP passthrough / renamed copy
      const isWebpOut = buf.length > 12 && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP';
      t.assert(!isWebpOut, 'download is not a WebP passthrough (RIFF/WEBP absent)');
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
