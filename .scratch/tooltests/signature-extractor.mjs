import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/signature extractor/i.test(heading), `heading is "Signature Extractor" (got: "${heading}")`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `image file picker present (count=${fileCount})`);

  const threshLoc = t.page.locator('input[name="threshold"]').first();
  t.assert((await threshLoc.count()) > 0, 'threshold number input present (name=threshold)');
  const threshInitial = (await threshLoc.count()) ? await threshLoc.inputValue().catch(() => '') : '';
  t.note(`threshold initial=${threshInitial}`);
  t.assert(threshInitial === '170', `threshold defaults to 170 (got "${threshInitial}")`);

  const btnCount = await t.page.getByRole('button', { name: /signature extractor/i }).count();
  t.assert(btnCount > 0, `"Signature Extractor" primary button present (count=${btnCount})`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/signature/i.test(bodyText), 'page explains signature extraction');
  t.assert(/threshold/i.test(bodyText), 'page labels threshold control');

  // PRIMARY real use case with OWN realistic input: a handwritten-style signature
  // in black ink on white paper, drawn here (600x300), saved as a fixture file.
  // NOT Try sample, NOT the blue gradient fixtures.
  const gen = await t.page.evaluate(async () => {
    const W = 600, H = 300;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    // signature text (handwriting-ish italic)
    ctx.fillStyle = '#111111';
    ctx.font = 'italic 700 78px "Segoe Script", cursive, serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('A. Rahman', 110, 138);
    // flourish underline stroke, like a real signed flourish
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(95, 205);
    ctx.bezierCurveTo(200, 245, 390, 165, 505, 208);
    ctx.bezierCurveTo(545, 222, 525, 242, 490, 228);
    ctx.stroke();
    // a couple of pen strokes for initials
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(150, 140, 34, Math.PI * 0.15, Math.PI * 1.75);
    ctx.stroke();
    const data = ctx.getImageData(0, 0, W, H).data;
    let dark = 0, white = 0, total = 0;
    for (let i = 0; i < data.length; i += 4) {
      total++;
      const lum = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
      if (lum < 80) dark++;
      if (lum > 245) white++;
    }
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    const b64 = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
    return { w: W, h: H, dark, white, total, b64, bytes: blob.size };
  }).catch((e) => ({ error: String(e).slice(0, 300) }));
  t.note(`generated signature source: ${JSON.stringify({ w: gen.w, h: gen.h, dark: gen.dark, white: gen.white, total: gen.total, bytes: gen.bytes, error: gen.error })}`);
  t.assert(!!gen.b64, `custom signature-on-paper image generated in browser (${gen.error || 'ok'})`);
  if (!gen.b64) return;
  t.assert(gen.w === 600 && gen.h === 300, `custom source is 600x300 (got ${gen.w}x${gen.h})`);
  t.assert(gen.white / gen.total > 0.7, `custom source is mostly white paper: white fraction ${((gen.white / gen.total) * 100).toFixed(1)}%`);
  t.assert(gen.dark > 500 && gen.dark / gen.total > 0.005, `custom source has substantial dark ink: ${gen.dark} px (${((gen.dark / gen.total) * 100).toFixed(2)}%)`);

  const srcName = 'custom-signature-qa.png';
  const srcPath = path.join(t.fixtures, srcName);
  fs.writeFileSync(srcPath, Buffer.from(gen.b64, 'base64'));
  const srcBytes = fs.readFileSync(srcPath);
  t.assert(srcBytes[0] === 0x89 && srcBytes[1] === 0x50, 'custom source file is a real PNG');
  t.note(`wrote ${srcPath} (${srcBytes.length} bytes)`);

  await t.uploadFirst([srcPath]);
  await t.page.waitForTimeout(800);

  // Custom realistic setting: threshold 180 (not the 170 default) for light pencil-edge ink.
  const CUSTOM_THRESHOLD = '180';
  await t.fill('threshold', CUSTOM_THRESHOLD);
  const threshAfter = await threshLoc.inputValue().catch(() => '');
  t.assert(threshAfter === CUSTOM_THRESHOLD, `threshold set to custom ${CUSTOM_THRESHOLD} (got "${threshAfter}")`);

  // Run the tool the way a customer would
  try {
    await t.clickButton(/signature extractor/i);
  } catch (e) {
    t.note(`normal Signature Extractor click blocked (${String(e).slice(0, 160)}), retrying with force click`);
    await t.page.locator('button[data-run], [data-wb-run]').first().click({ force: true, timeout: 10000 });
  }

  // Poll until output reflects OUR custom input (waitSettled can false-positive
  // on the placeholder output text).
  let ready = false;
  let settledError = '';
  for (let i = 0; i < 60; i++) {
    const state = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const imgs = out ? [...out.querySelectorAll('img')].filter((im) => im.complete && im.naturalWidth > 0) : [];
      const meta = (document.querySelector('[data-wb-meta]')?.textContent || '').trim();
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && a.hasAttribute('download'));
      const errEl = document.querySelector('#tool-form-error, [data-wb-error], [role="alert"]');
      const errText = errEl && !(errEl).hidden ? (errEl.textContent || '').trim() : '';
      return { imgs: imgs.length, meta, hasDl, errText };
    }).catch(() => ({ imgs: 0, meta: '', hasDl: false, errText: '' }));
    if (state.imgs > 0 && state.hasDl) { ready = true; break; }
    if (state.errText && i > 6) { settledError = state.errText; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`polled ready=${ready} error=${settledError}`);
  if (settledError) {
    t.assert(false, `tool error: ${settledError}`);
    return;
  }
  t.assert(ready, 'signature extraction produced a preview image + download link');

  const metaText = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
  const outputText = (await t.outputText().catch(() => '')) || '';
  t.note(`meta: ${(metaText || '').trim()} | outputText: ${outputText.slice(0, 200)}`);

  // Semantic pixel check on the preview: white paper -> transparent (alpha 0),
  // black ink -> opaque dark. Original source has alpha=255 everywhere and only
  // ~1/4 of pixels are ink; output must be mostly transparent with dark ink left.
  const pixelInfo = await t.page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('[data-wb-output] img')];
    const img = imgs[imgs.length - 1];
    if (!img) return { ok: false, reason: 'no preview img' };
    if (!img.complete || !img.naturalWidth) await new Promise((r) => { img.onload = r; img.onerror = r; setTimeout(r, 3000); });
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return { ok: false, reason: 'preview not loaded' };
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, w, h).data;
    let total = 0, transparent = 0, opaqueDark = 0, opaqueLight = 0, semi = 0;
    for (let i = 0; i < data.length; i += 4) {
      total++;
      const a = data[i + 3];
      const lum = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
      if (a === 0) transparent++;
      else if (a >= 200 && lum < 100) opaqueDark++;
      else if (a >= 200) opaqueLight++;
      else semi++;
    }
    const corner = ctx.getImageData(8, 8, 1, 1).data;
    const corner2 = ctx.getImageData(w - 8, h - 8, 1, 1).data;
    return {
      ok: true, w, h, total, transparent, opaqueDark, opaqueLight, semi,
      corner: [corner[0], corner[1], corner[2], corner[3]],
      corner2: [corner2[0], corner2[1], corner2[2], corner2[3]],
      transparentFrac: total ? transparent / total : 0,
      opaqueDarkFrac: total ? opaqueDark / total : 0,
    };
  }).catch((e) => ({ ok: false, reason: String(e).slice(0, 300) }));
  t.note(`preview pixel check: ${JSON.stringify(pixelInfo)}`);
  t.assert(!!pixelInfo.ok, `preview pixel check ran (${pixelInfo.reason || 'ok'})`);
  if (pixelInfo.ok) {
    t.assert(pixelInfo.w === 600 && pixelInfo.h === 300, `preview dimensions preserved 600x300 (got ${pixelInfo.w}x${pixelInfo.h})`);
    t.assert(pixelInfo.transparentFrac > 0.6, `white paper became transparent: transparent fraction ${(pixelInfo.transparentFrac * 100).toFixed(1)}%`);
    t.assert(pixelInfo.opaqueDark > 500, `dark ink preserved as strongly opaque (alpha>=200, lum<100): ${pixelInfo.opaqueDark} px (${(pixelInfo.opaqueDarkFrac * 100).toFixed(2)}%, semi=${pixelInfo.semi})`);
    t.assert(pixelInfo.opaqueLight < pixelInfo.opaqueDark, `strongly-opaque pixels are ink, not leftover paper: opaqueLight=${pixelInfo.opaqueLight} opaqueDark=${pixelInfo.opaqueDark}`);
    t.assert(pixelInfo.corner[3] === 0, `corner paper pixel is fully transparent alpha=0 (got ${pixelInfo.corner})`);
    t.assert(pixelInfo.corner2[3] === 0, `far corner paper pixel is fully transparent alpha=0 (got ${pixelInfo.corner2})`);
  }

  // Download and verify magic / name / PNG IHDR dimensions
  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(600);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (dl.length) {
    const d = dl[0];
    t.assert(d.bytes > 500, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic}, name=${d.name})`);
    t.assert(/custom-signature-qa-signature\.png$/i.test(d.name || ''), `download filename is custom-signature-qa-signature.png (got ${d.name})`);
    try {
      const dlPath = path.join(path.dirname(t.fixtures), 'downloads', 'signature-extractor', d.name);
      const buf = fs.readFileSync(dlPath);
      t.assert(buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a', 'download has PNG signature');
      const w = buf.length >= 24 ? buf.readUInt32BE(16) : -1;
      const h = buf.length >= 24 ? buf.readUInt32BE(20) : -1;
      t.assert(w === 600 && h === 300, `download PNG IHDR dimensions 600x300 (got ${w}x${h})`);
      t.assert(!buf.equals(srcBytes), 'download differs from source (paper was lifted to transparency)');
    } catch (e) {
      t.note(`IHDR check read failed: ${String(e).slice(0, 200)}`);
      t.assert(false, `downloaded PNG readable on disk (${String(e).slice(0, 120)})`);
    }
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
}
