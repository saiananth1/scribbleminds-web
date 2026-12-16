import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/vignette/i.test(heading), `heading mentions Vignette (got: ${heading})`);

  // Controls a customer would see
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file picker present (count=${fileCount})`);
  const strengthLoc = t.page.locator('input[name="strength"]').first();
  t.assert(await strengthLoc.count() > 0, 'strength input present (name=strength)');
  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/choose photo/i.test(bodyText), 'Choose photo label visible');
  t.assert(/vignette strength/i.test(bodyText), 'Vignette strength label visible');
  t.assert(await t.page.getByRole('button', { name: /Apply Vignette/i }).count() > 0, 'Apply Vignette button present');

  // PRIMARY real use case with OWN input: upload sample.png (480x300 gradient PNG fixture)
  // and set a CUSTOM strong strength 0.9 (default 0.65) -> expect "90% strength" and dark corners.
  const srcPath = path.join(t.fixtures, 'sample.png');
  const src = fs.readFileSync(srcPath);
  t.assert(src.length > 1000, `fixture sample.png is real PNG (${src.length} bytes)`);
  t.assert(src[0] === 0x89 && src[1] === 0x50, 'fixture sample.png has PNG magic');
  const srcW = src.readUInt32BE(16);
  const srcH = src.readUInt32BE(20);
  t.note(`source PNG ${srcW}x${srcH}, ${src.length} bytes`);
  t.assert(srcW === 480 && srcH === 300, `source sample.png is 480x300 (got ${srcW}x${srcH})`);

  await t.uploadFirst(['sample.png']);
  await t.page.waitForTimeout(800);
  await t.fill('strength', '0.9');
  const strengthVal = await strengthLoc.inputValue().catch(() => '');
  t.note(`strength after fill: ${strengthVal}`);
  t.assert(strengthVal === '0.9' || Number(strengthVal) === 0.9, `custom strength 0.9 set (got "${strengthVal}")`);

  // Run the way a customer would
  await t.clickButton(/Apply Vignette/i);

  // [data-wb-output] may start with placeholder, so poll for real download link/meta like other image tools.
  let settledKind = 'timeout';
  let settledError = '';
  for (let i = 0; i < 60; i++) {
    const errNow = await t.errorText().catch(() => '');
    if (errNow && !/try sample/i.test(errNow)) { settledKind = 'error'; settledError = errNow; break; }
    const ready = await t.page.evaluate(() => {
      const meta = (document.querySelector('[data-wb-meta]')?.textContent || '').trim();
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && a.hasAttribute('download'));
      const hasImg = !!document.querySelector('[data-wb-output] img');
      return /vignette/i.test(meta) || hasDl || hasImg;
    }).catch(() => false);
    if (ready) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled(polled): ${settledKind} error=${settledError}`);
  if (settledKind === 'error') {
    t.assert(false, `tool error: ${settledError}`);
    return;
  }
  t.assert(settledKind === 'output', 'vignette produced output/download');

  const meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
  const outputText = await t.outputText().catch(() => '');
  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  const combined = `${meta || ''} ${outputText || ''} ${bodyAfter || ''}`;
  t.note(`meta: ${meta || ''} | outputText: ${(outputText || '').slice(0, 300)}`);
  t.assert(/Applied radial vignette \(90% strength\)/i.test(combined), 'meta reports Applied radial vignette (90% strength) for custom 0.9 input');

  // Download and verify
  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(600);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (!dl.length) return;

  const d = dl[0];
  t.assert(d.bytes > 1000, `download non-empty (${d.bytes} bytes)`);
  t.assert(d.magic === 'png', `download magic is png (got ${d.magic}, name=${d.name})`);
  t.assert(/sample-vignette\.png$/i.test(d.name || ''), `download filename is sample-vignette.png (got ${d.name})`);

  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'vignette-effect', d.name);
  let buf;
  try {
    buf = fs.readFileSync(dlPath);
    t.assert(buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a', 'download has PNG signature');
    const outW = buf.readUInt32BE(16);
    const outH = buf.readUInt32BE(20);
    t.assert(outW === srcW && outH === srcH, `download PNG IHDR preserves ${srcW}x${srcH} (got ${outW}x${outH})`);
    t.assert(!buf.equals(src), 'downloaded PNG differs from source (vignette actually applied)');
  } catch (e) {
    t.assert(false, `downloaded file readable on disk (${String(e).slice(0, 160)})`);
    return;
  }

  // Semantic pixel check in-browser: corners much darker than original, centre ~unchanged
  const outB64 = buf.toString('base64');
  const origB64 = src.toString('base64');
  const metrics = await t.page.evaluate(async ([origB64, outB64]) => {
    async function load(b64) {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: 'image/png' });
      const bmp = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bmp.width; canvas.height = bmp.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bmp, 0, 0);
      return { w: bmp.width, h: bmp.height, data: ctx.getImageData(0, 0, bmp.width, bmp.height).data };
    }
    const orig = await load(origB64);
    const out = await load(outB64);
    function lumAt(img, x, y) {
      const i = (y * img.w + x) * 4;
      return 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2];
    }
    function meanRegion(img, x0, x1, y0, y1) {
      let s = 0, n = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { s += lumAt(img, x, y); n++; }
      return s / n;
    }
    const w = out.w, h = out.h;
    const bw = Math.max(5, Math.floor(w * 0.08));
    const bh = Math.max(5, Math.floor(h * 0.08));
    const origCorner = (meanRegion(orig, 0, bw, 0, bh) + meanRegion(orig, w - bw, w, 0, bh) + meanRegion(orig, 0, bw, h - bh, h) + meanRegion(orig, w - bw, w, h - bh, h)) / 4;
    const outCorner = (meanRegion(out, 0, bw, 0, bh) + meanRegion(out, w - bw, w, 0, bh) + meanRegion(out, 0, bw, h - bh, h) + meanRegion(out, w - bw, w, h - bh, h)) / 4;
    const cx0 = Math.floor(w / 2) - bw, cy0 = Math.floor(h / 2) - bh;
    const origCentre = meanRegion(orig, cx0, cx0 + bw * 2, cy0, cy0 + bh * 2);
    const outCentre = meanRegion(out, cx0, cx0 + bw * 2, cy0, cy0 + bh * 2);
    return { origW: orig.w, origH: orig.h, outW: out.w, outH: out.h, origCorner, outCorner, origCentre, outCentre };
  }, [origB64, outB64]).catch((e) => ({ error: String(e).slice(0, 300) }));
  t.note(`pixel metrics: ${JSON.stringify(metrics)}`);
  t.assert(!metrics.error, `pixel comparison ran (${metrics.error || 'ok'})`);
  if (!metrics.error) {
    t.assert(metrics.outW === metrics.origW && metrics.outH === metrics.origH, `pixel dims preserved ${metrics.outW}x${metrics.outH}`);
    t.assert(metrics.outCorner < metrics.origCorner * 0.5, `corners darkened at least 50%: out corner lum ${metrics.outCorner.toFixed(1)} < 50% of orig ${metrics.origCorner.toFixed(1)}`);
    t.assert(metrics.outCentre > metrics.origCentre * 0.8, `centre largely unchanged: out ${metrics.outCentre.toFixed(1)} > 80% of orig ${metrics.origCentre.toFixed(1)} (vignette is radial, not global darkening)`);
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
}
