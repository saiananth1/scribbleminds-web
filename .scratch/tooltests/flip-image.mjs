import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/flip image/i.test(h), `heading is Flip image (got "${h.trim()}")`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  // Flip direction control + primary button present before upload
  const dirLoc = t.page.getByLabel('Flip direction', { exact: false }).first();
  const dirCount = await dirLoc.count();
  t.assert(dirCount > 0, `Flip direction control present (count=${dirCount})`);
  if (dirCount > 0) {
    const initial = await dirLoc.inputValue().catch(() => '?');
    t.note(`initial direction value: ${initial}`);
    t.assert(initial === 'horizontal', `default direction is horizontal (got "${initial}")`);
  }
  const btnTexts = await t.page.getByRole('button').allTextContents().catch(() => []);
  t.note(`buttons before upload: ${JSON.stringify(btnTexts)}`);
  t.note('primary button may only enable after upload; checked below after upload');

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

  // Custom action: choose vertical (Top to bottom) instead of default horizontal
  // Preferred: label-based select; fallback to harness fill(name,...)
  let setOk = false;
  try {
    await dirLoc.selectOption('vertical');
    setOk = true;
  } catch (e) {
    t.note(`selectOption by label failed (${e.message}), trying t.fill`);
    try { await t.fill('direction', 'vertical'); setOk = true; } catch (e2) { t.note(`t.fill direction failed: ${e2.message}`); }
  }
  t.assert(setOk, 'set Flip direction to vertical via control');
  const dirVal = await dirLoc.inputValue().catch(() => (t.page.locator('select[name="direction"]').first().inputValue().catch(() => '?')));
  t.note(`direction after custom set: ${dirVal}`);
  t.assert(dirVal === 'vertical', `custom direction = vertical / Top to bottom (got "${dirVal}")`);

  t.assert((await t.page.getByRole('button', { name: /Flip image/i }).count()) > 0, 'primary Flip image button present after upload');
  await t.page.getByRole('button', { name: /Flip image/i }).first().click();

  // Poll for download link reflecting OUR uploaded file (sample-flip.png), not placeholder output.
  // waitSettled can false-positive, so poll link visibility + filename.
  let dlLink = null;
  let linkVisible = false;
  let linkName = '';
  for (let i = 0; i < 60; i++) {
    // Prefer the specific sample-flip link, fall back to any Download image link
    const specific = t.page.getByRole('link', { name: /Download image sample-flip\.png/i }).first();
    const generic = t.page.getByRole('link', { name: /Download image/i }).first();
    if (await specific.count().catch(() => 0)) {
      if (await specific.isVisible().catch(() => false)) { dlLink = specific; linkVisible = true; linkName = (await specific.textContent().catch(() => '')) || ''; break; }
    }
    if (await generic.count().catch(() => 0)) {
      if (await generic.isVisible().catch(() => false)) { dlLink = generic; linkVisible = true; linkName = (await generic.textContent().catch(() => '')) || ''; break; }
    }
    const err = await t.errorText();
    if (err) { t.note(`error while waiting: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  const errText = await t.errorText();
  t.assert(!errText, `no tool error after Flip image (error="${errText}")`);
  t.assert(linkVisible, `download link visible after flipping (link="${linkName.trim()}")`);
  t.note(`download link: ${linkName.trim()}`);
  t.assert(/Download image/i.test(linkName), `download link present (got "${linkName.trim()}"); filename verified from actual download below`);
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
  t.assert(/sample-flip\.png$/i.test(d.name), `download filename is sample-flip.png from uploaded file (got ${d.name})`);

  // PNG IHDR dimensions must be preserved 480x300
  const dest = path.join(process.cwd(), '.scratch', 'downloads', 'flip-image', d.name);
  const buf = fs.readFileSync(dest);
  const isPngSig = buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  t.assert(isPngSig, 'file starts with PNG signature');
  if (isPngSig) {
    const w = buf.readUInt32BE(16);
    const hgt = buf.readUInt32BE(20);
    t.note(`PNG dimensions: ${w}x${hgt}, bytes=${buf.length}, name=${d.name}`);
    t.assert(w === 480, `flipped width preserved = 480px (got ${w})`);
    t.assert(hgt === 300, `flipped height preserved = 300px (got ${hgt})`);
  }

  // Semantic verification in-browser: output must equal vertical mirror of original,
  // and NOT equal the original (asymmetric sample) nor a horizontal mirror.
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
      // sample grid to keep fast but representative
      for (let y = 0; y < out.h; y += 7) {
        for (let x = 0; x < out.w; x += 7) {
          let sx = x, sy = y;
          if (mode === 'vertical') sy = out.h - 1 - y;
          else if (mode === 'horizontal') sx = out.w - 1 - x;
          else if (mode === 'identical') { sx = x; sy = y; }
          const oi = (sy * orig.w + sx) * 4;
          const ui = (y * out.w + x) * 4;
          sum += Math.abs(out.data[ui] - orig.data[oi]) + Math.abs(out.data[ui + 1] - orig.data[oi + 1]) + Math.abs(out.data[ui + 2] - orig.data[oi + 2]) + Math.abs(out.data[ui + 3] - orig.data[oi + 3]);
          n++;
        }
      }
      return sum / Math.max(1, n);
    }
    // Probe the orange circle: original is bottom-right (w-50, h-40). After vertical flip it must be top-right.
    function pixel(img, x, y) {
      const i = (y * img.w + x) * 4;
      return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]];
    }
    return {
      origW: orig.w, origH: orig.h, outW: out.w, outH: out.h,
      diffVsVertical: meanDiff('vertical'),
      diffVsHorizontal: meanDiff('horizontal'),
      diffVsIdentical: meanDiff('identical'),
      origCircle: pixel(orig, orig.w - 50, orig.h - 40),
      outCircleTopRight: pixel(out, out.w - 50, 39),
      outCircleBottomRight: pixel(out, out.w - 50, out.h - 41),
      origTopLeft: pixel(orig, 10, 10),
      outBottomLeft: pixel(out, 10, out.h - 11),
    };
  }, [origB64, outB64]);
  t.note(`metrics: ${JSON.stringify(metrics)}`);

  t.assert(metrics.outW === metrics.origW && metrics.outH === metrics.origH,
    `dimensions preserved ${metrics.outW}x${metrics.outH} vs original ${metrics.origW}x${metrics.origH}`);
  t.assert(metrics.diffVsVertical < 2,
    `output matches VERTICAL mirror of original (mean RGBA diff vs vertical=${metrics.diffVsVertical.toFixed(3)} < 2)`);
  t.assert(metrics.diffVsVertical < metrics.diffVsIdentical * 0.2,
    `vertical flip is not identity: diffVsVertical ${metrics.diffVsVertical.toFixed(3)} << diffVsIdentical ${metrics.diffVsIdentical.toFixed(3)}`);
  t.assert(metrics.diffVsVertical < metrics.diffVsHorizontal * 0.2,
    `vertical flip is not horizontal: diffVsVertical ${metrics.diffVsVertical.toFixed(3)} << diffVsHorizontal ${metrics.diffVsHorizontal.toFixed(3)}`);
  // Circle colour moved: bottom-right in original (orange ~245,158,11) should now be top-right, not bottom-right
  const isOrange = (p) => p && p[0] > 200 && p[1] > 120 && p[1] < 190 && p[2] < 80;
  t.assert(isOrange(metrics.origCircle), `original orange circle at bottom-right confirmed: ${JSON.stringify(metrics.origCircle)}`);
  t.assert(isOrange(metrics.outCircleTopRight), `orange circle moved to top-right after vertical flip: ${JSON.stringify(metrics.outCircleTopRight)}`);
  t.assert(!isOrange(metrics.outCircleBottomRight), `orange circle no longer at bottom-right after vertical flip: ${JSON.stringify(metrics.outCircleBottomRight)}`);
}
