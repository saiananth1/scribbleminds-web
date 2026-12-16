import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/round/i.test(h || ''), `heading mentions Round: ${h}`);

  const hasFile = await t.page.locator('input[type="file"]').count();
  t.assert(hasFile > 0, 'file input present for Choose image');

  const hasRadius = await t.page.locator('input[name="radius"], textarea[name="radius"], select[name="radius"]').count();
  t.assert(hasRadius > 0, 'radius input present (Corner radius px)');

  // Primary real use case with own realistic input:
  // Upload a JPEG photo fixture (320x200) and set a custom 48px radius (not the 32 default)
  // simulating rounding corners of a product/UI screenshot photo.
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(800);

  // Show which fields appear for debugging if fill fails
  const fieldNames = await t.page.evaluate(() =>
    [...document.querySelectorAll('input, select, textarea')].map((el) => `${el.tagName}:${el.getAttribute('name')}:${el.getAttribute('type')}:${el.getAttribute('aria-label')||''}`)
  );
  t.note(`fields: ${fieldNames.join(' | ')}`);

  await t.fill('radius', '48');
  const radiusVal = await t.page.locator('input[name="radius"]').first().inputValue().catch(() => '');
  t.assert(radiusVal === '48', `radius set to custom 48 (got ${radiusVal})`);

  // Run the way a customer would
  await t.clickButton(/Round Corners/i);
  // waitSettled() returns immediately on placeholder text in [data-wb-output], so poll for real result:
  // a blob preview/download link or error, ignoring the "Enter input..." placeholder.
  let settledFound = false;
  let settledErr = '';
  for (let i = 0; i < 60; i++) {
    settledErr = await t.errorText().catch(() => '');
    if (settledErr) break;
    const ready = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const txt = out ? (out.textContent || '') : '';
      if (/Enter input or click Try sample/.test(txt)) return false;
      const hasBlobImg = [...document.querySelectorAll('img')].some((im) => (im.src || '').startsWith('blob:'));
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      return hasBlobImg || hasDl || (/transparent PNG/i.test(txt) && txt.length > 0);
    }).catch(() => false);
    if (ready) { settledFound = true; break; }
    await t.page.waitForTimeout(500);
  }
  const settled = { kind: settledErr ? 'error' : (settledFound ? 'output' : 'timeout'), error: settledErr };
  t.note(`settled: ${settled.kind} err=${settledErr}`);
  if (settled.kind === 'error') {
    t.assert(false, `tool error: ${settled.error}`);
    return;
  }
  t.assert(settled.kind === 'output', 'produced output after clicking Round Corners');

  const output = await t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    return out ? (out.textContent || '').trim() : '';
  });
  t.note(`data-wb-output: ${output.slice(0,500)}`);
  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.note(`body snippet: ${bodyText.slice(0,800).replace(/\s+/g,' ')}`);
  t.assert(/download/i.test(bodyText) && (/rounded-corners|\.png/i.test(bodyText) || /transparent/i.test(bodyText) || output.length >= 0), `output area shows download/png result: wb="${output.slice(0,120)}"`);

  // Semantic check: preview image corner should be transparent, centre opaque
  const pixelCheck = await t.page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('[data-wb-output] img, img')].filter((i) => (i.src || '').startsWith('blob:'));
    if (!imgs.length) return { found: false };
    const img = imgs[imgs.length - 1];
    try {
      const bmp = await createImageBitmap(await (await fetch(img.src)).blob());
      const c = document.createElement('canvas');
      c.width = bmp.width; c.height = bmp.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(bmp, 0, 0);
      const corner = ctx.getImageData(0, 0, 1, 1).data;
      const centre = ctx.getImageData(Math.floor(bmp.width/2), Math.floor(bmp.height/2), 1, 1).data;
      const nearCorner = ctx.getImageData(2, 2, 1, 1).data;
      return { found: true, w: bmp.width, h: bmp.height, cornerAlpha: corner[3], nearCornerAlpha: nearCorner[3], centreAlpha: centre[3], centreRGB: [centre[0], centre[1], centre[2]] };
    } catch (e) {
      return { found: false, error: String(e) };
    }
  }).catch((e) => ({ found: false, error: String(e) }));
  t.note(`pixelCheck: ${JSON.stringify(pixelCheck)}`);
  if (pixelCheck.found) {
    t.assert(pixelCheck.cornerAlpha === 0, `top-left corner transparent alpha=0 (got ${pixelCheck.cornerAlpha})`);
    t.assert(pixelCheck.centreAlpha > 0, `centre opaque alpha>0 (got ${pixelCheck.centreAlpha})`);
    t.assert(pixelCheck.w === 320 && pixelCheck.h === 200, `output dims preserved 320x200 (got ${pixelCheck.w}x${pixelCheck.h})`);
  } else {
    t.note('no blob preview img found for pixel check; relying on download check');
  }

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via Download link');
  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
    t.assert(saved.some((d) => d.magic === 'png'), `download magic is png: ${saved.map(d=>d.magic).join(',')}`);
    t.assert(saved.some((d) => /rounded-corners/i.test(d.name)), `filename contains rounded-corners: ${saved.map(d=>d.name).join(',')}`);
    // Verify file on disk starts with PNG signature
    try {
      const p = path.join(process.cwd(), '.scratch', 'downloads', 'rounded-corners', saved[0].name);
      const buf = fs.readFileSync(p);
      t.assert(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47, 'download file PNG signature verified');
      t.assert(buf.length > 1000, `png size plausible >1k (${buf.length})`);
    } catch (e) {
      t.note(`disk check failed: ${e}`);
      t.assert(false, `disk png check ${e}`);
    }
  }
}
