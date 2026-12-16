import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/grayscale/i.test(heading), `heading mentions Grayscale (got: ${heading.trim()})`);

  // Controls a customer would see (check DOM directly: run button may be hidden until file chosen)
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'image file picker present');
  const runText = await t.page.locator('button[data-run], [data-wb-run]').first().textContent().catch(() => '');
  t.assert(/convert grayscale/i.test(runText || ''), `primary "Convert Grayscale" button present (got: ${(runText || '').trim()})`);
  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/black-and-white|black and white|grayscale/i.test(bodyText), 'page explains black-and-white/grayscale conversion');
  t.assert(/download/i.test(bodyText), 'page mentions downloading the result');

  // PRIMARY real use case with OWN realistic input: upload the colorful photo.jpg fixture
  // (solid blue #2251ff background with white text, 320x200) -- NOT Try sample.
  const srcPath = path.join(t.fixtures, 'photo.jpg');
  const src = fs.readFileSync(srcPath);
  t.assert(src[0] === 0xff && src[1] === 0xd8, 'fixture photo.jpg is a real JPEG (SOI)');
  t.note(`custom input: photo.jpg ${src.length} bytes (colorful blue photo, 320x200)`);

  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(800);
  const fileLabel = await t.page.locator('[data-wb-file-label]').first().textContent().catch(() => '');
  t.note(`file label after upload: ${fileLabel || ''}`);
  // Label may or may not be populated by workbench; body check is a softer note only.
  const bodyAfter = await t.page.evaluate(() => document.body.innerText.slice(0, 2000)).catch(() => '');
  t.note(`after upload mentions photo.jpg: ${/photo\.jpg/i.test(bodyAfter)}`);

  // Run the tool the way a customer would
  try {
    await t.clickButton(/convert grayscale/i);
  } catch (e) {
    t.note(`normal Convert click blocked (${String(e).slice(0, 160)}), retrying with force click`);
    await t.page.locator('button[data-run], [data-wb-run]').first().click({ force: true, timeout: 10000 });
  }
  // NOTE: harness waitSettled() returns immediately because the placeholder
  // output text ("Enter input or click Try sample...") is non-empty, before
  // the async canvas conversion finishes. Poll ourselves for the real result:
  // a preview <img> / download link / grayscale meta appearing.
  let settledKind = 'timeout';
  let settledError = '';
  for (let i = 0; i < 60; i++) {
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { settledKind = 'error'; settledError = errNow; break; }
    const ready = await t.page.evaluate(() => {
      const hasImg = !!document.querySelector('[data-wb-output] img');
      const meta = (document.querySelector('[data-wb-meta]')?.textContent || '').trim();
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && a.hasAttribute('download'));
      return hasImg || /grayscale/i.test(meta) || hasDl;
    }).catch(() => false);
    if (ready) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled(polled): ${settledKind} error=${settledError}`);
  if (settledKind === 'error') {
    t.assert(false, `tool error: ${settledError}`);
    return;
  }
  t.assert(settledKind === 'output', 'grayscale conversion produced output/download');

  const meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
  const outputText = await t.outputText().catch(() => '');
  t.note(`meta: ${meta || ''} | outputText: ${(outputText || '').slice(0, 200)}`);
  t.assert(/grayscale/i.test(`${meta || ''} ${outputText || ''}`), 'meta/output reports grayscale filter applied');

  const previewCount = await t.page.locator('[data-wb-output] img').count().catch(() => 0);
  t.note(`preview img count in output: ${previewCount}`);
  t.assert(previewCount > 0, 'grayscale preview image rendered in output');

  // Semantic pixel check: original is strongly blue (R!=G!=B); after grayscale(100%)
  // sampled preview pixels must have R~=G~=B.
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
    let sampled = 0, nonGray = 0, maxDiff = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const diff = Math.max(r, g, b) - Math.min(r, g, b);
      sampled++;
      if (diff > maxDiff) maxDiff = diff;
      if (diff > 8) nonGray++;
    }
    return { ok: true, w, h, sampled, nonGray, maxDiff, nonGrayFrac: sampled ? nonGray / sampled : 1 };
  }).catch((e) => ({ ok: false, reason: String(e).slice(0, 300) }));
  t.note(`pixel check: ${JSON.stringify(pixelInfo)}`);
  t.assert(!!pixelInfo.ok, `preview pixel check ran (${pixelInfo.reason || 'ok'})`);
  if (pixelInfo.ok) {
    t.assert(pixelInfo.w === 320 && pixelInfo.h === 200, `preview dimensions preserved 320x200 (got ${pixelInfo.w}x${pixelInfo.h})`);
    t.assert(pixelInfo.sampled > 1000, `sampled many pixels (${pixelInfo.sampled})`);
    t.assert(pixelInfo.nonGrayFrac < 0.02, `pixels are grayscale: non-gray fraction ${(pixelInfo.nonGrayFrac * 100).toFixed(3)}% maxChannelDiff=${pixelInfo.maxDiff} (original blue photo would be ~100% non-gray)`);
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
    t.assert(d.bytes > 1000, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic}, name=${d.name})`);
    t.assert(/grayscale-image\.png$/i.test(d.name || ''), `download filename is photo-grayscale-image.png (got ${d.name})`);
    try {
      const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'grayscale-image', d.name);
      const buf = fs.readFileSync(dlPath);
      const pngSig = buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
      t.assert(pngSig, 'download has PNG signature');
      const w = buf.length >= 24 ? buf.readUInt32BE(16) : -1;
      const h = buf.length >= 24 ? buf.readUInt32BE(20) : -1;
      t.assert(w === 320 && h === 200, `PNG IHDR dimensions preserved 320x200 (got ${w}x${h})`);
      t.note(`verified PNG ${d.name}: ${buf.length} bytes, ${w}x${h}`);
    } catch (e) {
      t.note(`IHDR check read failed: ${String(e).slice(0, 200)}`);
    }
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
}
