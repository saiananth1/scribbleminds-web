import fs from 'node:fs';
import path from 'node:path';

function pngDims(buf) {
  if (!buf || buf.length < 24) return null;
  if (!(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

export default async function run(t) {
  await t.goto();
  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/convert dng to png/i.test(heading), `heading mentions Convert DNG to PNG: ${heading}`);

  const hasFile = await t.page.locator('input[type="file"]').count();
  const hasWidth = await t.page.locator('[name="width"]').count();
  const hasHeight = await t.page.locator('[name="height"]').count();
  t.assert(hasFile > 0, 'file upload present');
  t.assert(hasWidth > 0, 'width field [name=width] present');
  t.assert(hasHeight > 0, 'height field [name=height] present');

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/choose dng/i.test(body0), 'page shows Choose DNG control');
  t.assert(/dng \(\.dng\)|16 mb/i.test(body0), 'page shows DNG format/limits note');
  const trySampleCount = await t.page.getByRole('button', { name: 'Try sample' }).count().catch(() => 0);
  t.note(`Try sample buttons on browser workflow page: ${trySampleCount} (using own real DNG upload regardless)`);

  // PRIMARY real use case with OWN realistic input:
  // A real Bayer-mosaic DNG fixture from repo tests (96x64, 16-bit, DNGVersion tag) - not faked bytes.
  // Custom action: resize output to 48x32 (half size), distinct from default 96x64.
  const dngPath = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/bayer.dng';
  try {
    const src = fs.readFileSync(dngPath);
    t.assert(src.length > 1000, `real DNG fixture exists, ${src.length} bytes`);
    // TIFF/DNG magic: II*\0 little-endian
    t.assert(src[0] === 0x49 && src[1] === 0x49 && src[2] === 0x2a && src[3] === 0x00, 'fixture is little-endian TIFF/DNG container');
    t.note(`fixture bayer.dng ${src.length} bytes`);
  } catch (e) {
    t.assert(false, `could not read real DNG fixture: ${String(e).slice(0, 200)}`);
    return;
  }

  await t.uploadFirst([dngPath]);
  await t.page.waitForTimeout(800);

  // Poll until file is staged as a customer would see it
  let staged = false;
  for (let i = 0; i < 30; i++) {
    const txt = await t.page.locator('body').innerText().catch(() => '');
    if (/bayer\.dng/i.test(txt)) { staged = true; t.note(`staged text snippet: ${txt.slice(0, 400).replace(/\s+/g, ' ')}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(staged, 'uploaded bayer.dng appears in staged selection');

  // Custom resizing - the customer intent that must be reflected in output
  await t.fill('width', '48');
  await t.fill('height', '32');
  const vals = await t.page.evaluate(() => ({
    width: document.querySelector('[name="width"]')?.value || '',
    height: document.querySelector('[name="height"]')?.value || '',
  })).catch(() => ({}));
  t.note(`field values: ${JSON.stringify(vals)}`);
  t.assert(vals.width === '48', `width field holds custom 48 (got: ${vals.width})`);
  t.assert(vals.height === '32', `height field holds custom 32 (got: ${vals.height})`);

  // Run the way a customer would: primary action button
  const runCount = await t.page.getByRole('button', { name: /convert dng to png/i }).count();
  t.assert(runCount > 0, '"Convert DNG to PNG" button present');
  await t.clickButton(/convert dng to png/i);

  // Poll until output reflects OUR custom input (48x32 / bayer.png), not placeholder/default
  let settled = 'timeout';
  let lastBody = '';
  let lastErr = '';
  for (let i = 0; i < 140; i++) {
    lastErr = await t.errorText().catch(() => '');
    // some errors are not in #tool-form-error; also scan body for known error phrases near end? errorText + form error check is harness standard
    if (lastErr) { settled = 'error'; break; }
    lastBody = await t.page.locator('body').innerText().catch(() => '');
    const hasReady = /your image is ready to download/i.test(lastBody);
    const hasBayerPng = /bayer\.png/i.test(lastBody);
    const hasDl = await t.page.evaluate(() => [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')))).catch(() => false);
    if (hasReady && hasBayerPng && hasDl) { settled = 'output'; break; }
    if (hasReady && hasDl) { settled = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled=${settled} err=${lastErr} bodySnippet=${lastBody.slice(0, 600).replace(/\s+/g, ' ')}`);
  if (settled === 'error') {
    t.assert(false, `tool error: ${lastErr}`);
    return;
  }
  t.assert(settled === 'output', 'conversion produced ready/download output reflecting bayer.dng');
  t.assert(/your image is ready to download/i.test(lastBody), 'result shows "Your image is ready to download."');
  t.assert(/bayer\.png/i.test(lastBody), 'result shows bayer.png output filename');

  // Dimension readout in result should reflect custom 48x32 (allow x, ×, etc. and file-size text in between)
  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  const has48x32 = /48\s*(?:x|×|\*)\s*32/i.test(bodyAfter);
  t.note(`body mentions 48x32 dimension readout: ${has48x32}`);
  // Not fatal if UI format differs - downloaded PNG IHDR below is authoritative; record as assert only if snippet shows dims section
  // We'll assert later on file; here note it
  t.note(`result area (first 800 chars around bayer.png): ${(bodyAfter.match(/.{0,120}bayer\.png.{0,200}/is) || [''])[0].replace(/\s+/g, ' ')}`);

  // Download verification - semantic, via harness download capture
  const clicked = await t.clickDownloadLink(/download image/i).catch(() => false) || await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(800);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured via clickDownloadLink+saveDownloads');
  if (saved.length) {
    const d = saved[saved.length - 1];
    t.assert(d.bytes > 0, `download non-empty (${d.name} ${d.bytes} bytes)`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
    t.assert(/bayer\.png$/i.test(d.name), `download filename is bayer.png (got ${d.name})`);

    try {
      const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'dng-to-png', d.name);
      const buf = fs.readFileSync(dlPath);
      const dims = pngDims(buf);
      t.note(`download PNG dims: ${JSON.stringify(dims)} bytes=${buf.length} sig=${buf.subarray(0, 8).toString('hex')}`);
      t.assert(!!dims, 'downloaded file has valid PNG IHDR');
      if (dims) {
        // Authoritative semantic check: custom resize to 48x32 applied, NOT default 96x64
        t.assert(dims.w === 48 && dims.h === 32, `download dimensions are custom 48x32 (got ${dims.w}x${dims.h}, source was 96x64)`);
      }

      // Decode in browser and verify it is a real, non-uniform image at 48x32
      const pixelCheck = await t.page.evaluate(async ([b64]) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, c.width, c.height).data;
        const seen = new Set();
        let nonBlack = 0, nonWhite = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (i % 16 === 0) seen.add(`${data[i] >> 4},${data[i+1] >> 4},${data[i+2] >> 4}`);
          if (!(data[i] === 0 && data[i+1] === 0 && data[i+2] === 0)) nonBlack++;
          if (!(data[i] === 255 && data[i+1] === 255 && data[i+2] === 255)) nonWhite++;
        }
        return { w: c.width, h: c.height, distinctBuckets: seen.size, nonBlack, nonWhite, total: c.width * c.height };
      }, [buf.toString('base64')]).catch((e) => ({ error: String(e).slice(0, 300) }));
      t.note(`pixelCheck: ${JSON.stringify(pixelCheck)}`);
      t.assert(pixelCheck && pixelCheck.w === 48 && pixelCheck.h === 32, `decoded PNG is 48x32 (got ${pixelCheck && pixelCheck.w}x${pixelCheck && pixelCheck.h})`);
      if (pixelCheck && pixelCheck.distinctBuckets !== undefined) {
        t.assert(pixelCheck.distinctBuckets > 3, `decoded image is non-uniform demosaiced photo, many colour buckets (got ${pixelCheck.distinctBuckets})`);
        t.assert(pixelCheck.nonBlack > pixelCheck.total * 0.5, `most pixels are not black (real developed image, got ${pixelCheck.nonBlack}/${pixelCheck.total})`);
      }
    } catch (e) {
      t.assert(false, `download semantic check failed: ${String(e).slice(0, 300)}`);
    }
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);
}
