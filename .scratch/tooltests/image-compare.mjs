import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading=${heading}`);
  t.assert(/image\s*compare/i.test(heading), `heading is Image Compare: "${heading}"`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);
  const multiple = await t.page.locator('input[type="file"]').first().evaluate((el) => !!el.multiple).catch(() => false);
  t.assert(multiple === true, `file input allows multiple selection for two images (multiple=${multiple})`);

  const runCount = await t.page.getByRole('button', { name: /image\s*compare/i }).count();
  t.assert(runCount >= 1, `primary Image Compare button present (count=${runCount})`);

  const bodyBefore = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  t.note(`bodyBefore=${bodyBefore.slice(0, 1000).replace(/\n/g, ' | ')}`);
  t.assert(/image\s*compare/i.test(bodyBefore), 'page body mentions Image Compare');

  // OWN realistic inputs (not Try sample, whose two sample PNGs are identical -> 0.0 diff):
  // "before" hero 400x200 blue, "after" hero 260x200 orange/red.
  // Expected output canvas (images-extras.ts): width=400+260+8=668, height=max(200,200)=200
  // Expected download: image-compare.png 668x200, meta "Side-by-side comparison · average per-channel difference X / 255 (Y%)."
  // Blue vs orange/red must give a clearly non-zero mean difference.
  async function genPng(w, h, colors, label, sublabel) {
    return t.page.evaluate(async ([w, h, colors, label, sublabel]) => {
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, colors[0]); grad.addColorStop(1, colors[1]);
      ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff'; ctx.font = '700 28px sans-serif';
      ctx.fillText(label, 24, 80);
      ctx.font = '400 18px sans-serif';
      ctx.fillText(sublabel, 24, 112);
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(w - 40, h - 36, 20, 0, Math.PI * 2); ctx.fill();
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
      if (!blob) return '';
      return await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
    }, [w, h, colors, label, sublabel]);
  }

  const b64A = await genPng(400, 200, ['#2251ff', '#00a9f4'], 'BEFORE hero', 'old homepage banner 400x200');
  const b64B = await genPng(260, 200, ['#f59e0b', '#ef4444'], 'AFTER hero', 'redesign 260x200');
  t.assert(!!b64A && b64A.length > 100, 'generated custom BEFORE 400x200 PNG in browser');
  t.assert(!!b64B && b64B.length > 100, 'generated custom AFTER 260x200 PNG in browser');

  const pathA = path.join(t.fixtures, 'customer-compare-before-400x200.png');
  const pathB = path.join(t.fixtures, 'customer-compare-after-260x200.png');
  fs.writeFileSync(pathA, Buffer.from(b64A, 'base64'));
  fs.writeFileSync(pathB, Buffer.from(b64B, 'base64'));

  for (const [p, expW, expH] of [[pathA, 400, 200], [pathB, 260, 200]]) {
    const buf = fs.readFileSync(p);
    t.assert(buf.length > 1000 && buf[0] === 0x89 && buf[1] === 0x50, `${path.basename(p)} is non-empty PNG (${buf.length} bytes)`);
    t.assert(buf.readUInt32BE(16) === expW && buf.readUInt32BE(20) === expH,
      `${path.basename(p)} IHDR ${expW}x${expH} (got ${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)})`);
  }

  // Upload MY two images the way a customer would, then click primary action
  await t.uploadFirst([pathA, pathB]);
  await t.page.waitForTimeout(700);

  const fileVal = await t.page.locator('input[type="file"]').first().evaluate((el) =>
    Array.from(el.files || []).map((f) => `${f.name}:${f.size}`).join(',')).catch(() => '');
  t.note(`selected files=${fileVal}`);
  t.assert(/customer-compare-before-400x200\.png/.test(fileVal) && /customer-compare-after-260x200\.png/.test(fileVal),
    `two custom fixture files selected: ${fileVal}`);

  await t.clickButton(/image\s*compare/i);

  // Poll until output reflects MY custom (non-identical) input, not placeholder/sample 0.0-diff
  let settledKind = 'timeout';
  let settledError = '';
  let lastMeta = '';
  let lastHasDl = false;
  for (let i = 0; i < 60; i++) {
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { settledKind = 'error'; settledError = errNow; break; }
    const snap = await t.page.evaluate(() => {
      const meta = (document.querySelector('[data-wb-meta]')?.textContent || '').trim();
      const out = (document.querySelector('[data-wb-output]')?.textContent || '').trim();
      const hasImg = !!document.querySelector('[data-wb-output] img');
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && (a.hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      return { meta, out, hasImg, hasDl };
    }).catch(() => ({ meta: '', out: '', hasImg: false, hasDl: false }));
    lastMeta = snap.meta || snap.out || '';
    lastHasDl = snap.hasDl;
    const m = `${snap.meta} ${snap.out}`.match(/average per-channel difference\s+([\d.]+)\s*\/\s*255/i);
    if (m && parseFloat(m[1]) > 0 && snap.hasDl) { settledKind = 'output'; break; }
    if (snap.hasDl && /side-by-side comparison/i.test(`${snap.meta} ${snap.out}`)) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled(polled): ${settledKind} error=${settledError} meta=${lastMeta} hasDl=${lastHasDl}`);
  if (settledKind === 'error') { t.assert(false, `tool error: ${settledError}`); return; }
  t.assert(settledKind === 'output', 'image-compare run produced output reflecting custom blue-vs-orange input');

  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'unknown', output: '' }));
  t.note(`harness waitSettled kind=${settled.kind} output=${(settled.output || '').slice(0, 300)}`);

  const meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
  const outputText = await t.outputText().catch(() => '');
  const combined = `${meta || ''} ${outputText || ''}`;
  t.note(`meta=${meta || ''} | outputText=${(outputText || '').slice(0, 300)}`);
  t.assert(/side-by-side comparison/i.test(combined), `meta says Side-by-side comparison (got "${combined.trim().slice(0, 200)}")`);

  const m = combined.match(/average per-channel difference\s+([\d.]+)\s*\/\s*255\s*\(([\d.]+)%\)/i);
  t.assert(!!m, `meta reports average per-channel difference X / 255 (Y%) (got "${combined.trim().slice(0, 200)}")`);
  if (m) {
    const diff = parseFloat(m[1]);
    const pct = parseFloat(m[2]);
    t.note(`parsed diff=${diff} pct=${pct}`);
    t.assert(diff > 10, `mean difference >10 for blue (#2251ff/#00a9f4) vs orange-red (#f59e0b/#ef4444), not identical-sample 0.0 (got ${diff})`);
    t.assert(Math.abs(pct - (diff / 255) * 100) < 0.2, `percent consistent: ${pct}% ≈ ${diff}/255*100=${((diff / 255) * 100).toFixed(1)}%`);
  }

  const previewCount = await t.page.locator('[data-wb-output] img').count().catch(() => 0);
  t.note(`preview img count=${previewCount}`);
  t.assert(previewCount > 0, 'preview image rendered in output');

  const previewDims = await t.page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('[data-wb-output] img')];
    const img = imgs[imgs.length - 1];
    if (!img) return { ok: false, reason: 'no preview img' };
    if (!img.complete || !img.naturalWidth) await new Promise((r) => { img.onload = r; img.onerror = r; setTimeout(r, 3000); });
    return { ok: !!img.naturalWidth, w: img.naturalWidth, h: img.naturalHeight };
  }).catch((e) => ({ ok: false, reason: String(e).slice(0, 200) }));
  t.note(`preview dims=${JSON.stringify(previewDims)}`);
  if (previewDims.ok) {
    t.assert(previewDims.w === 668 && previewDims.h === 200,
      `preview dimensions 668x200 = 400+260+8 x max(200,200) (got ${previewDims.w}x${previewDims.h})`);
  } else {
    t.note(`preview dims unavailable: ${previewDims.reason || ''} (download IHDR will be authoritative)`);
  }

  // Download verification
  const clicked = await t.clickDownloadLink().catch(() => false);
  t.note(`downloadLinkClicked=${clicked}`);
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(800);
  const saved = await t.saveDownloads();
  t.note(`savedDownloads=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured via clickDownloadLink+saveDownloads (count=${saved.length})`);

  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 1000, `download non-empty (>1k: ${d.bytes} bytes, name=${d.name})`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
    t.assert(/image-compare\.png$/i.test(d.name || ''), `download filename is image-compare.png (got ${d.name})`);
    try {
      const dest = path.join(process.cwd(), '.scratch', 'downloads', 'image-compare', d.name);
      const buf = fs.readFileSync(dest);
      t.assert(buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a', 'download has PNG signature');
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      t.note(`download IHDR ${w}x${h} bytes=${buf.length} path=${dest}`);
      t.assert(w === 668 && h === 200, `download PNG dimensions 668x200 = 400+260+8 x 200 for custom pair (got ${w}x${h})`);
    } catch (e) {
      t.note(`read download failed: ${String(e).slice(0, 200)}`);
      t.assert(false, `could read saved download for IHDR check: ${String(e).slice(0, 120)}`);
    }
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);

  await t.screenshot().catch(() => {});
}
