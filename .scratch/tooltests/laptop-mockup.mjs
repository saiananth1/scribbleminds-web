import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/laptop mockup/i.test(heading), `heading mentions Laptop Mockup (got: ${heading.trim()})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'screenshot file picker present');
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`file accept: ${accept || ''}`);
  t.assert(/\.png|\.jpg/i.test(accept || ''), 'file picker accepts png/jpg images');
  const runText = await t.page.locator('button[data-run], [data-wb-run]').first().textContent().catch(() => '');
  t.assert(/laptop mockup/i.test(runText || ''), `primary "Laptop Mockup" button present (got: ${(runText || '').trim()})`);
  const sampleCount = await t.page.getByRole('button', { name: 'Try sample' }).count();
  t.assert(sampleCount > 0, 'Try sample button present (not used for primary case)');
  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/choose file/i.test(bodyText), 'page labels Choose file(s) upload control');
  t.assert(/screenshot on a laptop screen/i.test(bodyText), 'page explains screenshot on a laptop screen');

  // PRIMARY real use case with OWN realistic input (not Try sample alone):
  // upload photo.jpg fixture (320x200 JPEG, solid #2251ff with "Photo Sample" text)
  // like a customer framing a product/app screenshot photo in a laptop.
  const srcPath = path.join(t.fixtures, 'photo.jpg');
  const src = fs.readFileSync(srcPath);
  t.assert(src[0] === 0xff && src[1] === 0xd8, 'fixture photo.jpg is a real JPEG');
  t.note(`custom input: photo.jpg ${src.length} bytes (320x200 JPEG screenshot/photo fixture)`);

  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(800);
  // Poll briefly until uploaded filename is reflected
  let afterUpload = '';
  for (let i = 0; i < 10; i++) {
    afterUpload = await t.page.locator('body').innerText().catch(() => '');
    if (/photo\.jpg/i.test(afterUpload)) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`after upload mentions photo.jpg: ${/photo\.jpg/i.test(afterUpload)}`);
  t.assert(/photo\.jpg/i.test(afterUpload), 'uploaded photo.jpg filename shown after upload');

  // Run the tool the way a customer would
  try {
    await t.clickButton(/laptop mockup/i);
  } catch (e) {
    t.note(`normal Laptop Mockup click blocked (${String(e).slice(0, 160)}), retrying with force click`);
    await t.page.locator('button[data-run], [data-wb-run]').first().click({ force: true, timeout: 10000 });
  }

  // Poll ourselves: placeholder output may be non-empty before async render finishes.
  let settledKind = 'timeout';
  let settledError = '';
  for (let i = 0; i < 60; i++) {
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { settledKind = 'error'; settledError = errNow; break; }
    const ready = await t.page.evaluate(() => {
      const hasImg = !!document.querySelector('[data-wb-output] img');
      const meta = (document.querySelector('[data-wb-meta]')?.textContent || '').trim();
      const out = (document.querySelector('[data-wb-output]')?.textContent || '').trim();
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && a.hasAttribute('download'));
      return (hasImg && hasDl) || /laptop mockup rendered/i.test(meta + ' ' + out);
    }).catch(() => false);
    if (ready) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled(polled): ${settledKind} error=${settledError}`);
  if (settledKind === 'error') {
    t.assert(false, `tool error: ${settledError}`);
    return;
  }
  t.assert(settledKind === 'output', 'laptop mockup render produced output/download');

  const meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
  const outputText = await t.outputText().catch(() => '');
  t.note(`meta: ${meta || ''} | outputText: ${(outputText || '').slice(0, 300)}`);
  t.assert(/laptop mockup rendered/i.test(`${meta || ''} ${outputText || ''}`), 'meta/output reports Laptop mockup rendered');

  const previewCount = await t.page.locator('[data-wb-output] img').count().catch(() => 0);
  t.note(`preview img count in output: ${previewCount}`);
  t.assert(previewCount > 0, 'mockup preview image rendered in output');

  // Semantic pixel/dimension check on the preview:
  // source photo.jpg 320x200, extraW 64, extraH 92 => 384 x 292.
  // Bezel pixel (60,10) must be #1f2937 (31,41,55).
  // Photo interior pixel (52,38) => source (20,20) solid #2251ff (34,81,255) approx (JPEG).
  // Keyboard base center (192,245) must be #374151 (55,65,81).
  // Corner (2,2) transparent (alpha 0).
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
    const px = (x, y) => { const d = ctx.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2], d[3]]; };
    return { ok: true, w, h, corner: px(2, 2), bezel: px(60, 10), photo: px(52, 38), base: px(192, 245) };
  }).catch((e) => ({ ok: false, reason: String(e).slice(0, 300) }));
  t.note(`pixel check: ${JSON.stringify(pixelInfo)}`);
  t.assert(!!pixelInfo.ok, `preview pixel check ran (${pixelInfo.reason || 'ok'})`);
  if (pixelInfo.ok) {
    t.assert(pixelInfo.w === 384 && pixelInfo.h === 292, `preview framed dimensions 384x292 = 320+64 by 200+92 (got ${pixelInfo.w}x${pixelInfo.h})`);
    const eq = (a, b, tol = 3) => Array.isArray(a) && a.length >= 3 && a.slice(0, 3).every((v, i) => Math.abs(v - b[i]) <= tol);
    t.assert(eq(pixelInfo.bezel, [31, 41, 55]), `bezel pixel is laptop frame #1f2937 (got ${JSON.stringify(pixelInfo.bezel)})`);
    t.assert(eq(pixelInfo.photo, [34, 81, 255], 12), `photo interior pixel is source JPEG blue #2251ff approx (got ${JSON.stringify(pixelInfo.photo)})`);
    t.assert(eq(pixelInfo.base, [55, 65, 81]), `keyboard base pixel is #374151 (got ${JSON.stringify(pixelInfo.base)})`);
    t.assert(pixelInfo.corner[3] === 0, `corner pixel is transparent (got alpha ${pixelInfo.corner[3]})`);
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
    t.assert(/laptop-mockup\.png$/i.test(d.name || ''), `download filename ends laptop-mockup.png (got ${d.name})`);
    t.assert(/photo/i.test(d.name || ''), `download filename keeps custom source stem photo (got ${d.name})`);
    try {
      const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'laptop-mockup', d.name);
      const buf = fs.readFileSync(dlPath);
      const pngSig = buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
      t.assert(pngSig, 'download has PNG signature');
      const w = buf.length >= 24 ? buf.readUInt32BE(16) : -1;
      const h = buf.length >= 24 ? buf.readUInt32BE(20) : -1;
      t.assert(w === 384 && h === 292, `PNG IHDR framed dimensions 384x292 (got ${w}x${h})`);
      t.note(`verified PNG ${d.name}: ${buf.length} bytes, ${w}x${h}`);
    } catch (e) {
      t.note(`IHDR check read failed: ${String(e).slice(0, 200)}`);
      t.assert(false, `IHDR check read failed: ${String(e).slice(0, 120)}`);
    }
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
}
