import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/rotate image/i.test(h), `heading is Rotate image (got "${h.trim()}")`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  // Rotation control present before upload
  const rotLoc = t.page.getByLabel('Rotation', { exact: false }).first();
  const rotCount = await rotLoc.count();
  t.assert(rotCount > 0, `Rotation control present (count=${rotCount})`);
  if (rotCount > 0) {
    const initial = await rotLoc.inputValue().catch(() => '?');
    t.note(`initial rotation value: ${initial}`);
    t.assert(initial === '90', `default rotation is 90 clockwise (got "${initial}")`);
  }

  // PRIMARY real use case: upload our OWN 480x300 PNG fixture (not Try sample)
  await t.uploadFirst(['sample.png']);

  // Poll until original-image preview reflects the upload
  const preview = t.page.getByRole('img', { name: 'Preview of the original image' });
  let previewVisible = false;
  for (let i = 0; i < 40 && !previewVisible; i++) {
    previewVisible = await preview.first().isVisible().catch(() => false);
    if (!previewVisible) await t.page.waitForTimeout(500);
  }
  t.assert(previewVisible, 'original image preview visible after uploading sample.png (480x300)');
  if (!previewVisible) {
    t.note(`preview not visible; error=${await t.errorText()}`);
    return;
  }

  // Custom action: choose 270 (90 degrees counterclockwise) instead of default 90 clockwise
  let setOk = false;
  try {
    await rotLoc.selectOption('270');
    setOk = true;
  } catch (e) {
    t.note(`selectOption by label failed (${e.message}), trying t.fill`);
    try { await t.fill('angle', '270'); setOk = true; } catch (e2) { t.note(`t.fill angle failed: ${e2.message}`); }
  }
  t.assert(setOk, 'set Rotation to 270 via control');
  const rotVal = await rotLoc.inputValue().catch(() => (t.page.locator('select[name="angle"]').first().inputValue().catch(() => '?')));
  t.note(`rotation after custom set: ${rotVal}`);
  t.assert(rotVal === '270', `custom rotation = 270 / 90deg counterclockwise (got "${rotVal}")`);

  t.assert((await t.page.getByRole('button', { name: /Rotate image/i }).count()) > 0, 'primary Rotate image button present after upload');
  await t.page.getByRole('button', { name: /Rotate image/i }).first().click();

  // Poll for download link reflecting OUR uploaded file, not placeholder output
  let linkVisible = false;
  let linkName = '';
  for (let i = 0; i < 60; i++) {
    const specific = t.page.getByRole('link', { name: /Download image sample-rotate\.png/i }).first();
    const generic = t.page.getByRole('link', { name: /Download image/i }).first();
    let found = null;
    if (await specific.count().catch(() => 0)) {
      if (await specific.isVisible().catch(() => false)) found = specific;
    }
    if (!found && await generic.count().catch(() => 0)) {
      if (await generic.isVisible().catch(() => false)) found = generic;
    }
    if (found) {
      linkVisible = true;
      linkName = (await found.textContent().catch(() => '')) || '';
      break;
    }
    const err = await t.errorText();
    if (err) { t.note(`error while waiting: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  const errText = await t.errorText();
  t.assert(!errText, `no tool error after Rotate image (error="${errText}")`);
  t.assert(linkVisible, `download link visible after rotating (link="${linkName.trim()}")`);
  t.note(`download link: ${linkName.trim()}`);
  if (!linkVisible) return;

  const outText = await t.outputText().catch(() => '');
  t.note(`output text: ${outText.slice(0, 300)}`);

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'clicked download link');
  await t.page.waitForTimeout(800);

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (count=${saved.length})`);
  if (!saved.length) return;
  const d = saved[0];
  t.assert(d.bytes > 0, `download non-empty (${d.bytes} bytes)`);
  t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
  t.assert(/sample-rotate\.png$/i.test(d.name), `download filename is sample-rotate.png from uploaded file (got ${d.name})`);

  // Quarter turn must swap dimensions: 480x300 -> 300x480
  const dest = path.join(process.cwd(), '.scratch', 'downloads', 'rotate-image', d.name);
  const buf = fs.readFileSync(dest);
  const isPngSig = buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  t.assert(isPngSig, 'file starts with PNG signature');
  if (isPngSig) {
    const w = buf.readUInt32BE(16);
    const hgt = buf.readUInt32BE(20);
    t.note(`PNG dimensions: ${w}x${hgt}, bytes=${buf.length}, name=${d.name}`);
    t.assert(w === 300, `rotated width swapped to 300px (got ${w})`);
    t.assert(hgt === 480, `rotated height swapped to 480px (got ${hgt})`);
  }

  // Semantic verification: output must equal 270 CW / 90 CCW rotation of original,
  // and NOT 90 CW. Mapping for 90 CCW: out(x,y) = orig(W-1-y, x).
  // For 90 CW: out(x,y) = orig(y, H-1-x).
  const outB64 = buf.toString('base64');
  const origB64 = fs.readFileSync(path.join(t.fixtures, 'sample.png')).toString('base64');
  const metrics = await t.page.evaluate(async ([origB64, outB64]) => {
    async function load(b64, mime) {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: mime });
      const bmp = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bmp.width; canvas.height = bmp.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bmp, 0, 0);
      return { w: bmp.width, h: bmp.height, data: ctx.getImageData(0, 0, bmp.width, bmp.height).data };
    }
    const orig = await load(origB64, 'image/png');
    const out = await load(outB64, 'image/png');
    function meanDiff(mode) {
      let sum = 0, n = 0;
      for (let y = 0; y < out.h; y += 7) {
        for (let x = 0; x < out.w; x += 7) {
          let sx, sy;
          if (mode === 'ccw270') { sx = orig.w - 1 - y; sy = x; }
          else { sx = y; sy = orig.h - 1 - x; }
          if (sx < 0 || sy < 0 || sx >= orig.w || sy >= orig.h) continue;
          const oi = (sy * orig.w + sx) * 4;
          const ui = (y * out.w + x) * 4;
          sum += Math.abs(out.data[ui] - orig.data[oi]) + Math.abs(out.data[ui + 1] - orig.data[oi + 1]) + Math.abs(out.data[ui + 2] - orig.data[oi + 2]) + Math.abs(out.data[ui + 3] - orig.data[oi + 3]);
          n++;
        }
      }
      return sum / Math.max(1, n);
    }
    function pixel(img, x, y) {
      const i = (y * img.w + x) * 4;
      return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]];
    }
    return {
      origW: orig.w, origH: orig.h, outW: out.w, outH: out.h,
      diffVsCCW270: meanDiff('ccw270'),
      diffVsCW90: meanDiff('cw90'),
      origCircle: pixel(orig, orig.w - 50, orig.h - 40),
      outCircleCCW: pixel(out, orig.h - 40, orig.w - 1 - (orig.w - 50)),
      outCircleCW: pixel(out, 39, orig.w - 50),
    };
  }, [origB64, outB64]);
  t.note(`metrics: ${JSON.stringify(metrics)}`);

  t.assert(metrics.outW === 300 && metrics.outH === 480,
    `dimensions swapped ${metrics.outW}x${metrics.outH} vs original ${metrics.origW}x${metrics.origH}`);
  t.assert(metrics.diffVsCCW270 < 2,
    `output matches 90deg CCW (270deg CW) rotation of original (mean diff vs CCW=${metrics.diffVsCCW270.toFixed(3)} < 2)`);
  t.assert(metrics.diffVsCCW270 < metrics.diffVsCW90 * 0.2,
    `rotation is CCW not CW90: diffVsCCW ${metrics.diffVsCCW270.toFixed(3)} << diffVsCW90 ${metrics.diffVsCW90.toFixed(3)}`);
  const isOrange = (p) => p && p[0] > 200 && p[1] > 120 && p[1] < 190 && p[2] < 80;
  t.assert(isOrange(metrics.origCircle), `original orange circle at bottom-right confirmed: ${JSON.stringify(metrics.origCircle)}`);
  t.assert(isOrange(metrics.outCircleCCW), `orange circle moved to top-right after CCW turn: ${JSON.stringify(metrics.outCircleCCW)}`);
  t.assert(!isOrange(metrics.outCircleCW), `orange circle not at CW90 position: ${JSON.stringify(metrics.outCircleCW)}`);
}
