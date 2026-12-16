import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/binary black & white threshold/i.test(heading), `heading is "Binary Black & White Threshold" (got: "${heading}")`);

  // Controls a customer would see
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `image file picker present (count=${fileCount})`);

  const threshCount = await t.page.locator('input[name="threshold"]').count();
  t.assert(threshCount > 0, `threshold number input present (count=${threshCount})`);
  const threshInitial = threshCount ? await t.page.locator('input[name="threshold"]').first().inputValue().catch(() => '') : '';
  t.note(`threshold initial=${threshInitial}`);
  t.assert(threshInitial === '128', `threshold defaults to 128 (got "${threshInitial}")`);

  const btnCount = await t.page.getByRole('button', { name: /apply threshold/i }).count();
  t.assert(btnCount > 0, `"Apply Threshold" primary button present (count=${btnCount})`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/choose image/i.test(bodyText), '"Choose image" label visible');
  t.assert(/luminance cutoff/i.test(bodyText), '"Luminance cutoff (0-255)" label visible');
  t.assert(/black-and-white|black & white|1-bit/i.test(bodyText), 'page explains binary black-and-white conversion');

  // PRIMARY real use case with OWN realistic input: upload photo.jpg fixture
  // (320x200 solid blue #2251ff background, white "Photo Sample" text) -- NOT Try sample.
  // Blue luminance ~= 0.299*34+0.587*81+0.114*255 ~= 87, white text = 255.
  const srcPath = path.join(t.fixtures, 'photo.jpg');
  const src = fs.readFileSync(srcPath);
  t.assert(src[0] === 0xff && src[1] === 0xd8, 'fixture photo.jpg is a real JPEG (SOI)');
  t.note(`custom input: photo.jpg ${src.length} bytes (blue photo, 320x200)`);

  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(800);

  // Custom realistic setting: a higher cutoff for cleaning a scan (150, not the 128 default).
  // At 150: blue background (lum ~87) -> black, white text (255) -> white.
  const CUSTOM_THRESHOLD = '150';
  await t.fill('threshold', CUSTOM_THRESHOLD);
  const threshAfter = await t.page.locator('input[name="threshold"]').first().inputValue().catch(() => '');
  t.assert(threshAfter === CUSTOM_THRESHOLD, `threshold set to custom ${CUSTOM_THRESHOLD} (got "${threshAfter}")`);

  // Run the tool the way a customer would
  try {
    await t.clickButton(/apply threshold/i);
  } catch (e) {
    t.note(`normal Apply Threshold click blocked (${String(e).slice(0, 160)}), retrying with force click`);
    await t.page.locator('button[data-run], [data-wb-run]').first().click({ force: true, timeout: 10000 });
  }

  // Poll for the real result (harness waitSettled can return early on placeholder text)
  let settledKind = 'timeout';
  let settledError = '';
  for (let i = 0; i < 60; i++) {
    const errNow = await t.errorText().catch(() => '');
    if (errNow && !await t.page.evaluate(() => !!document.querySelector('[data-wb-output] img')).catch(() => false)) {
      // only fail fast on error if there is no preview yet; keep polling briefly
      if (i > 4) { settledKind = 'error'; settledError = errNow; break; }
    }
    const ready = await t.page.evaluate(() => {
      const hasImg = !!document.querySelector('[data-wb-output] img');
      const meta = (document.querySelector('[data-wb-meta]')?.textContent || '').trim();
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && a.hasAttribute('download'));
      return hasImg || /Processed 320/.test(meta) || hasDl;
    }).catch(() => false);
    if (ready) { settledKind = 'output'; break; }
    if (settledKind === 'error') break;
    await t.page.waitForTimeout(500);
  }
  t.note(`settled(polled): ${settledKind} error=${settledError}`);
  if (settledKind === 'error') {
    t.assert(false, `tool error: ${settledError}`);
    return;
  }
  t.assert(settledKind === 'output', 'threshold conversion produced output/download');

  const meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
  const outputText = (await t.outputText().catch(() => '')) || '';
  t.note(`meta: ${(meta || '').trim()} | outputText: ${outputText.slice(0, 200)}`);
  t.assert(/Processed 320\s*×\s*200/i.test(`${meta || ''} ${outputText}`), 'meta/output reports "Processed 320 × 200 image."');

  const previewCount = await t.page.locator('[data-wb-output] img').count().catch(() => 0);
  t.note(`preview img count in output: ${previewCount}`);
  t.assert(previewCount > 0, 'threshold preview image rendered in output');

  // Semantic pixel check: EVERY preview pixel must be pure black (0,0,0) or pure white
  // (255,255,255) -- the definition of 1-bit thresholding. Original blue photo has
  // ~0 pixels like that, so this fails if the tool does nothing / only grayscales.
  // Corner (background) must be black because blue lum ~87 < custom cutoff 150.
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
    let sampled = 0, black = 0, white = 0, nonBinary = 0, nonGray = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      sampled++;
      if (!(r === g && g === b)) nonGray++;
      if (r === 0 && g === 0 && b === 0) black++;
      else if (r === 255 && g === 255 && b === 255) white++;
      else nonBinary++;
    }
    const corner = ctx.getImageData(10, 10, 1, 1).data;
    const corner2 = ctx.getImageData(w - 10, h - 10, 1, 1).data;
    return {
      ok: true, w, h, sampled, black, white, nonBinary, nonGray,
      corner: [corner[0], corner[1], corner[2]],
      corner2: [corner2[0], corner2[1], corner2[2]],
      blackFrac: sampled ? black / sampled : 0,
      whiteFrac: sampled ? white / sampled : 0,
      binaryFrac: sampled ? (black + white) / sampled : 0,
    };
  }).catch((e) => ({ ok: false, reason: String(e).slice(0, 300) }));
  t.note(`pixel check: ${JSON.stringify(pixelInfo)}`);
  t.assert(!!pixelInfo.ok, `preview pixel check ran (${pixelInfo.reason || 'ok'})`);
  if (pixelInfo.ok) {
    t.assert(pixelInfo.w === 320 && pixelInfo.h === 200, `preview dimensions preserved 320x200 (got ${pixelInfo.w}x${pixelInfo.h})`);
    t.assert(pixelInfo.sampled > 1000, `sampled many pixels (${pixelInfo.sampled})`);
    t.assert(pixelInfo.binaryFrac > 0.99, `pixels are pure 1-bit black/white: binary fraction ${(pixelInfo.binaryFrac * 100).toFixed(3)}% nonBinary=${pixelInfo.nonBinary} nonGray=${pixelInfo.nonGray} (original blue photo would be ~0%)`);
    t.assert(pixelInfo.blackFrac > 0.5, `background became black at cutoff 150: black fraction ${(pixelInfo.blackFrac * 100).toFixed(1)}%`);
    t.assert(pixelInfo.whiteFrac > 0.01 && pixelInfo.white > 0, `white text preserved: white fraction ${(pixelInfo.whiteFrac * 100).toFixed(2)}% (${pixelInfo.white} px)`);
    t.assert(pixelInfo.corner[0] === 0 && pixelInfo.corner[1] === 0 && pixelInfo.corner[2] === 0, `corner background pixel is pure black (got ${pixelInfo.corner}) -- blue (34,81,255) thresholded below 150`);
    t.assert(pixelInfo.corner2[0] === 0 && pixelInfo.corner2[1] === 0 && pixelInfo.corner2[2] === 0, `far corner pixel is pure black (got ${pixelInfo.corner2})`);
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
    t.assert(/photo-threshold-image\.png$/i.test(d.name || ''), `download filename is photo-threshold-image.png (got ${d.name})`);
    try {
      const dlPath = path.join(path.dirname(t.fixtures), 'downloads', 'threshold-image', d.name);
      const buf = fs.readFileSync(dlPath);
      const pngSig = buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
      t.assert(pngSig, 'download has PNG signature');
      const w = buf.length >= 24 ? buf.readUInt32BE(16) : -1;
      const h = buf.length >= 24 ? buf.readUInt32BE(20) : -1;
      t.assert(w === 320 && h === 200, `PNG IHDR dimensions preserved 320x200 (got ${w}x${h})`);
      t.assert(!buf.equals(src), 'download differs from source photo.jpg (image was actually transformed)');
      t.note(`verified PNG ${d.name}: ${buf.length} bytes, ${w}x${h}`);
    } catch (e) {
      t.note(`IHDR check read failed: ${String(e).slice(0, 200)}`);
      t.assert(false, `downloaded PNG readable on disk (${String(e).slice(0, 120)})`);
    }
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
}
