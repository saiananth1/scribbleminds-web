import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/blur/i.test(h), `heading mentions blur: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file upload control present (count=${fileCount})`);

  const radiusLoc = t.page.locator('input[name="radius"]').first();
  t.assert(await radiusLoc.count() > 0, 'blur radius input present (name=radius)');

  const applyBtn = t.page.getByRole('button', { name: /Apply Blur/i });
  t.assert(await applyBtn.count() > 0, 'Apply Blur button present');

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Blur radius/i.test(bodyText), 'page labels Blur radius control');

  // PRIMARY real use case: own photo fixture, custom radius (default is 8)
  await t.uploadFirst(['photo.jpg']);
  await t.fill('radius', '12');
  const radiusVal = await radiusLoc.inputValue().catch(() => '');
  t.note(`radius after fill: ${radiusVal}`);
  t.assert(radiusVal === '12', `custom blur radius 12 set (got "${radiusVal}")`);

  await t.clickButton(/Apply Blur/i);
  // [data-wb-output] starts with placeholder text, so waitSettled would return
  // instantly. Poll for the real result: a blob download anchor.
  let hasDownload = false;
  try {
    await t.page.waitForFunction(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }, null, { timeout: 20000 });
    hasDownload = true;
  } catch { hasDownload = false; }
  const settled = await t.waitSettled(5000);
  t.note(`settled: ${settled.kind} hasDownloadLink=${hasDownload} output=${(settled.output || '').slice(0, 300)}`);
  t.assert(hasDownload, 'tool produced a download result link after Apply Blur');
  const err = await t.errorText();
  t.assert(!err, `no tool error${err ? `: ${err}` : ''}`);

  const outText = await t.outputText().catch(() => '');
  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  t.note(`outputText: ${outText.slice(0, 300)}`);
  t.note(`body contains Applied blur: ${/Applied blur/i.test(bodyAfter)}`);
  t.assert(/Applied blur/i.test(bodyAfter) || /blur/i.test(outText), 'result text mentions blur filter applied');

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (!saved.length) return;

  const dl = saved[0];
  t.assert(dl.bytes > 500, `download non-empty (${dl.bytes} bytes)`);
  t.assert(dl.magic === 'png', `download magic is png (got ${dl.magic})`);
  t.assert(/blur-image\.png$/i.test(dl.name), `download filename indicates blur PNG: ${dl.name}`);
  t.assert(/photo-.*\.png$/i.test(dl.name), `download derived from uploaded photo.jpg: ${dl.name}`);

  // Semantic verification in-browser: dimensions preserved, edges smoothed vs original
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'blur-image', dl.name);
  const outB64 = fs.readFileSync(dlPath).toString('base64');
  const origB64 = fs.readFileSync(path.join(t.fixtures, 'photo.jpg')).toString('base64');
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
    const orig = await load(origB64, 'image/jpeg');
    const out = await load(outB64, 'image/png');
    function meanAbsDiffH(img) {
      let sum = 0, n = 0, maxStep = 0;
      for (let y = 0; y < img.h; y++) {
        for (let x = 0; x < img.w - 1; x++) {
          const i = (y * img.w + x) * 4;
          const d = Math.abs(img.data[i] - img.data[i + 4]) + Math.abs(img.data[i + 1] - img.data[i + 5]) + Math.abs(img.data[i + 2] - img.data[i + 6]);
          sum += d; n++; if (d > maxStep) maxStep = d;
        }
      }
      return { mean: sum / Math.max(1, n), maxStep };
    }
    return {
      origW: orig.w, origH: orig.h, outW: out.w, outH: out.h,
      origDiff: meanAbsDiffH(orig), outDiff: meanAbsDiffH(out),
    };
  }, [origB64, outB64]);
  t.note(`metrics: ${JSON.stringify(metrics)}`);

  t.assert(metrics.outW === metrics.origW && metrics.outH === metrics.origH,
    `output dimensions preserved ${metrics.outW}x${metrics.outH} vs original ${metrics.origW}x${metrics.origH}`);
  t.assert(metrics.outDiff.mean < metrics.origDiff.mean * 0.6,
    `blur smoothed edges: output mean|dx|=${metrics.outDiff.mean.toFixed(3)} < 60% of original ${metrics.origDiff.mean.toFixed(3)}`);
  t.assert(metrics.outDiff.maxStep < metrics.origDiff.maxStep,
    `blur reduced max edge step: ${metrics.outDiff.maxStep} < ${metrics.origDiff.maxStep}`);
}
