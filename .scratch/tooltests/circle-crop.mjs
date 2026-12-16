import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/circle crop/i.test(heading), `heading mentions Circle Crop (got: ${heading})`);

  // Controls a customer would see
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file picker present (count=${fileCount})`);
  const runText = await t.page.locator('button[data-run], [data-wb-run]').first().textContent().catch(() => '');
  t.note(`primary button text: ${(runText || '').trim()}`);
  t.assert(/crop circle/i.test(runText || ''), `primary "Crop Circle" button present (got: ${(runText || '').trim()})`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/choose image/i.test(bodyText), 'Choose image label visible');
  t.assert(/circle/i.test(bodyText), 'page explains circle crop');
  t.assert(/download/i.test(bodyText), 'page mentions downloading result');

  // PRIMARY real use case with OWN realistic input: upload sample.png fixture
  // (480x300 blue gradient PNG) -- NOT Try sample. Expect center-crop to 300x300.
  const srcPath = path.join(t.fixtures, 'sample.png');
  const src = fs.readFileSync(srcPath);
  t.assert(src.length > 1000, `fixture sample.png is real PNG (${src.length} bytes)`);
  t.assert(src[0] === 0x89 && src[1] === 0x50 && src[2] === 0x4e && src[3] === 0x47, 'fixture sample.png has PNG magic');
  const srcW = src.readUInt32BE(16);
  const srcH = src.readUInt32BE(20);
  t.note(`source PNG ${srcW}x${srcH}, ${src.length} bytes`);
  t.assert(srcW === 480 && srcH === 300, `source sample.png is 480x300 (got ${srcW}x${srcH})`);
  const expectedSide = Math.min(srcW, srcH); // 300

  await t.uploadFirst(['sample.png']);
  await t.page.waitForTimeout(800);
  const bodyAfter = await t.page.evaluate(() => document.body.innerText.slice(0, 2000)).catch(() => '');
  t.note(`after upload mentions sample.png: ${/sample\.png/i.test(bodyAfter)}`);

  // Run the way a customer would
  try {
    await t.clickButton(/crop circle/i);
  } catch (e) {
    t.note(`normal Crop Circle click blocked (${String(e).slice(0, 160)}), retrying force`);
    await t.page.locator('button[data-run], [data-wb-run]').first().click({ force: true, timeout: 10000 });
  }

  // Poll for real result (waitSettled can return early on placeholder output)
  let settledKind = 'timeout';
  let settledError = '';
  for (let i = 0; i < 60; i++) {
    const errNow = await t.errorText().catch(() => '');
    if (errNow && !/try sample/i.test(errNow)) { settledKind = 'error'; settledError = errNow; break; }
    const ready = await t.page.evaluate(() => {
      const hasImg = !!document.querySelector('[data-wb-output] img');
      const meta = (document.querySelector('[data-wb-meta]')?.textContent || '').trim();
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && a.hasAttribute('download'));
      return hasImg || /exported transparent/i.test(meta) || hasDl;
    }).catch(() => false);
    if (ready) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled(polled): ${settledKind} error=${settledError}`);
  if (settledKind === 'error') {
    t.assert(false, `tool error: ${settledError}`);
    return;
  }
  t.assert(settledKind === 'output', 'circle crop produced output/download');

  const meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
  const outputText = await t.outputText().catch(() => '');
  const combinedMeta = `${meta || ''} ${outputText || ''}`;
  t.note(`meta: ${meta || ''} | outputText: ${(outputText || '').slice(0, 300)}`);
  t.assert(/exported transparent png/i.test(combinedMeta), 'meta reports exported transparent PNG');
  t.assert(new RegExp(`${expectedSide}\\s*[×x]\\s*${expectedSide}`).test(combinedMeta), `meta reports ${expectedSide} × ${expectedSide} px (got: ${combinedMeta.trim().slice(0, 200)})`);

  // Semantic pixel check on preview: square, corners transparent, centre opaque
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
    const corner = Array.from(ctx.getImageData(0, 0, w, h).data.slice(0, 4));
    const centreIdx = (Math.floor(h / 2) * w + Math.floor(w / 2)) * 4;
    const all = ctx.getImageData(0, 0, w, h).data;
    const centre = Array.from(all.slice(centreIdx, centreIdx + 4));
    const corners = [
      Array.from(all.slice(0, 4)),
      Array.from(all.slice((w - 1) * 4, (w) * 4)),
      Array.from(all.slice(((h - 1) * w) * 4, ((h - 1) * w + 1) * 4)),
      Array.from(all.slice(((h - 1) * w + (w - 1)) * 4, ((h - 1) * w + (w - 1)) * 4 + 4)),
    ];
    return { ok: true, w, h, corner, centre, corners };
  }).catch((e) => ({ ok: false, reason: String(e).slice(0, 300) }));
  t.note(`pixel check: ${JSON.stringify(pixelInfo)}`);
  t.assert(!!pixelInfo.ok, `preview pixel check ran (${pixelInfo.reason || 'ok'})`);
  if (pixelInfo.ok) {
    t.assert(pixelInfo.w === expectedSide && pixelInfo.h === expectedSide, `preview is square ${expectedSide}x${expectedSide} (got ${pixelInfo.w}x${pixelInfo.h})`);
    t.assert(pixelInfo.corner[3] === 0, `top-left corner transparent alpha=0 (got RGBA ${pixelInfo.corner.join(',')})`);
    t.assert(pixelInfo.corners.every((c) => c[3] === 0), `all 4 corners transparent (got ${JSON.stringify(pixelInfo.corners)})`);
    t.assert(pixelInfo.centre[3] > 200, `centre opaque alpha>200 (got RGBA ${pixelInfo.centre.join(',')})`);
  }

  // Download and verify magic / name / IHDR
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
    t.assert(/sample-circle-crop\.png$/i.test(d.name || ''), `download filename is sample-circle-crop.png (got ${d.name})`);
    try {
      const dlPath = path.join(path.dirname(t.fixtures), 'downloads', 'circle-crop', d.name);
      const buf = fs.readFileSync(dlPath);
      t.assert(buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a', 'download has PNG signature');
      const outW = buf.readUInt32BE(16);
      const outH = buf.readUInt32BE(20);
      t.assert(outW === expectedSide && outH === expectedSide, `download PNG IHDR is ${expectedSide}x${expectedSide} (got ${outW}x${outH})`);
      t.assert(!buf.equals(src), 'downloaded PNG differs from source (actually cropped)');
      t.note(`verified PNG ${d.name}: ${buf.length} bytes, ${outW}x${outH}`);
    } catch (e) {
      t.note(`IHDR check read failed: ${String(e).slice(0, 200)}`);
      t.assert(false, `downloaded file readable on disk (${String(e).slice(0, 120)})`);
    }
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
}
