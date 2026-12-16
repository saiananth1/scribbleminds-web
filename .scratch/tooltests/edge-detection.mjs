import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/edge detection/i.test(heading), `heading is "Edge Detection" (got: "${heading}")`);

  // Controls a customer would see
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `image file picker present (count=${fileCount})`);

  const btnCount = await t.page.getByRole('button', { name: /^Edge Detection$/i }).count();
  t.assert(btnCount > 0, `"Edge Detection" primary button present (count=${btnCount})`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  const labelTexts = await t.page.locator('label').allTextContents().catch(() => []);
  t.note(`labels: ${labelTexts.join(' | ')}`);
  t.assert(labelTexts.some((s) => /choose file/i.test(s)) || /choose file/i.test(bodyText), `"Choose file(s)" label visible (labels: ${labelTexts.join(' | ')})`);
  t.assert(/sobel|outline/i.test(bodyText), 'page explains Sobel edges / outlines');

  // PRIMARY real use case with OUR OWN custom image (NOT Try sample, NOT a fixture):
  // 240x160, left half pure black, right half pure white => one sharp vertical
  // edge at x=119/120, plus a black rectangle on the white side (edges around it).
  // Sobel expectation: flat areas (both black AND white) -> 0/black, only the
  // thin boundary lines -> bright (255). Filename will be custom-edge-qa-edges.png.
  const b64 = await t.page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 240; c.height = 160;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, 240, 160);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(120, 0, 120, 160);
    ctx.fillStyle = '#000000'; ctx.fillRect(180, 60, 40, 40); // black rect on white side
    ctx.fillStyle = '#808080'; ctx.fillRect(30, 110, 40, 30); // gray rect on black side
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    return await new Promise((res) => { const rd = new FileReader(); rd.onload = () => res(String(rd.result).split(',')[1]); rd.readAsDataURL(blob); });
  });
  const customPath = path.join(t.fixtures, 'custom-edge-qa.png');
  fs.writeFileSync(customPath, Buffer.from(b64, 'base64'));
  const src = fs.readFileSync(customPath);
  t.assert(src[0] === 0x89 && src[1] === 0x50, 'custom input is a real PNG (magic)');
  const srcW = src.readUInt32BE(16), srcH = src.readUInt32BE(20);
  t.assert(srcW === 240 && srcH === 160, `custom input is 240x160 (got ${srcW}x${srcH})`);
  t.note(`custom input: custom-edge-qa.png ${src.length} bytes, 240x160 black/white split`);

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(800);
  const fileLabel = await t.page.locator('[data-wb-file-label]').textContent().catch(() => '');
  t.note(`file label after upload: ${fileLabel}`);
  if (fileLabel) t.assert(/custom-edge-qa\.png/.test(fileLabel), `file label shows custom-edge-qa.png: ${fileLabel}`);

  // Run the way a customer would
  try {
    await t.clickButton(/^Edge Detection$/i);
  } catch (e) {
    t.note(`normal Edge Detection click blocked (${String(e).slice(0, 160)}), retrying with force click`);
    await t.page.locator('button[data-run], [data-wb-run]').first().click({ force: true, timeout: 10000 });
  }

  // Poll for the REAL result tied to OUR input (waitSettled can false-positive on placeholder)
  let settledKind = 'timeout';
  let settledError = '';
  for (let i = 0; i < 60; i++) {
    const state = await t.page.evaluate(() => {
      const meta = (document.querySelector('[data-wb-meta]')?.textContent || '').trim();
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && /edges\.png/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      const errEl = document.querySelector('#tool-form-error, [data-wb-error], [role="alert"]');
      const err = errEl && !errEl.hidden ? (errEl.textContent || '').trim() : '';
      return { meta, hasDl, err };
    }).catch(() => ({ meta: '', hasDl: false, err: '' }));
    if (state.hasDl && /custom-edge-qa-edges\.png/.test(state.meta)) { settledKind = 'output'; break; }
    if (state.err && i > 4) { settledKind = 'error'; settledError = state.err; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled(polled): ${settledKind} error=${settledError}`);
  if (settledKind === 'error') { t.assert(false, `tool error: ${settledError}`); return; }
  t.assert(settledKind === 'output', 'edge detection produced output/download for custom-edge-qa.png');

  const meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
  const outputText = (await t.outputText().catch(() => '')) || '';
  t.note(`meta: ${(meta || '').trim()} | outputText: ${outputText.slice(0, 200)}`);
  t.assert(/custom-edge-qa-edges\.png\s*\(240\s*×\s*160\)/.test(`${meta || ''} ${outputText}`), 'meta reports "custom-edge-qa-edges.png (240 × 160)"');

  const previewCount = await t.page.locator('[data-wb-output] img').count().catch(() => 0);
  t.note(`preview img count in output: ${previewCount}`);
  t.assert(previewCount > 0, 'edge preview image rendered in output');

  // Semantic Sobel pixel check on the preview (last img):
  // - every pixel grayscale (R=G=B, A=255) — the Sobel magnitude is written to all channels
  // - flat black AND flat white areas -> 0 (black); only thin boundaries bright
  // - boundary columns x=119,120 at mid-height bright; 5px away black
  const pixelInfo = await t.page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('[data-wb-output] img')];
    const img = imgs[imgs.length - 1];
    if (!img) return { ok: false, reason: 'no preview img' };
    if (!img.complete || !img.naturalWidth) await new Promise((r) => { img.onload = r; img.onerror = r; setTimeout(r, 3000); });
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return { ok: false, reason: 'preview not loaded' };
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, w, h).data;
    let sampled = 0, black = 0, bright = 0, nonGray = 0, nonOpaque = 0;
    for (let i = 0; i < data.length; i += 4) {
      sampled++;
      if (!(data[i] === data[i + 1] && data[i + 1] === data[i + 2])) nonGray++;
      if (data[i + 3] !== 255) nonOpaque++;
      if (data[i] === 0) black++;
      if (data[i] >= 200) bright++;
    }
    const px = (x, y) => { const d = ctx.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2], d[3]]; };
    return {
      ok: true, w, h, sampled, black, bright, nonGray, nonOpaque,
      blackFrac: sampled ? black / sampled : 0,
      brightFrac: sampled ? bright / sampled : 0,
      cornerBlack: px(10, 10),          // flat black side
      cornerWhite: px(230, 10),         // flat white side -> also black (no edge)
      leftOfEdge: px(114, 80),          // 5px left of boundary
      edgeL: px(119, 80),               // boundary column, black side
      edgeR: px(120, 80),               // boundary column, white side
      rightOfEdge: px(125, 80),         // 5px right of boundary
      rectEdge: px(180, 80),            // left edge of black rect on white side
      rectInside: px(200, 80),          // inside black rect (flat)
    };
  }).catch((e) => ({ ok: false, reason: String(e).slice(0, 300) }));
  t.note(`pixel check: ${JSON.stringify(pixelInfo)}`);
  t.assert(!!pixelInfo.ok, `preview pixel check ran (${pixelInfo.reason || 'ok'})`);
  if (pixelInfo.ok) {
    t.assert(pixelInfo.w === 240 && pixelInfo.h === 160, `preview dimensions preserved 240x160 (got ${pixelInfo.w}x${pixelInfo.h})`);
    t.assert(pixelInfo.sampled === 38400, `sampled all pixels (${pixelInfo.sampled})`);
    t.assert(pixelInfo.nonGray === 0, `every pixel is grayscale R=G=B (nonGray=${pixelInfo.nonGray})`);
    t.assert(pixelInfo.nonOpaque === 0, `every pixel fully opaque (nonOpaque=${pixelInfo.nonOpaque})`);
    t.assert(pixelInfo.cornerBlack[0] === 0, `flat black corner is black (got ${pixelInfo.cornerBlack})`);
    t.assert(pixelInfo.cornerWhite[0] === 0, `flat white corner is black -- no edge there (got ${pixelInfo.cornerWhite})`);
    t.assert(pixelInfo.edgeL[0] >= 200 && pixelInfo.edgeR[0] >= 200, `vertical boundary columns bright (edgeL=${pixelInfo.edgeL} edgeR=${pixelInfo.edgeR})`);
    t.assert(pixelInfo.leftOfEdge[0] === 0 && pixelInfo.rightOfEdge[0] === 0, `pixels 5px from boundary are black -- edge is thin (left=${pixelInfo.leftOfEdge} right=${pixelInfo.rightOfEdge})`);
    t.assert(pixelInfo.rectInside[0] === 0, `inside black rect is black/flat (got ${pixelInfo.rectInside})`);
    t.assert(pixelInfo.rectEdge[0] >= 150, `black-rect boundary on white side is bright (got ${pixelInfo.rectEdge})`);
    t.assert(pixelInfo.bright > 200, `hundreds of bright edge pixels (bright=${pixelInfo.bright})`);
    t.assert(pixelInfo.blackFrac > 0.9, `most pixels black/flat: black fraction ${(pixelInfo.blackFrac * 100).toFixed(2)}%`);
    t.assert(pixelInfo.brightFrac < 0.1, `bright pixels are a thin minority: ${(pixelInfo.brightFrac * 100).toFixed(2)}%`);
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
    t.assert(d.bytes > 100, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic}, name=${d.name})`);
    t.assert(/custom-edge-qa-edges\.png$/i.test(d.name || ''), `download filename is custom-edge-qa-edges.png (got ${d.name})`);
    try {
      const dlPath = path.join(path.dirname(t.fixtures), 'downloads', 'edge-detection', d.name);
      const buf = fs.readFileSync(dlPath);
      const pngSig = buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
      t.assert(pngSig, 'download has PNG signature');
      const w = buf.length >= 24 ? buf.readUInt32BE(16) : -1;
      const h = buf.length >= 24 ? buf.readUInt32BE(20) : -1;
      t.assert(w === 240 && h === 160, `PNG IHDR dimensions preserved 240x160 (got ${w}x${h})`);
      t.assert(!buf.equals(src), 'download differs from source custom image (image was actually transformed)');
    } catch (e) {
      t.note(`IHDR check read failed: ${String(e).slice(0, 200)}`);
      t.assert(false, `downloaded PNG readable on disk (${String(e).slice(0, 120)})`);
    }
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
}
