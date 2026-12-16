import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/photo.*sketch|pencil/i.test(h), `heading mentions photo-to-sketch: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file upload control present (count=${fileCount})`);

  t.assert(await t.page.getByRole('button', { name: /Photo To Sketch/i }).count() > 0, 'Photo To Sketch action button present');

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/pencil|sketch/i.test(body0), 'page describes pencil sketch conversion');
  t.note(`initial body snippet: ${body0.slice(0, 400).replace(/\s+/g, ' ')}`);

  // PRIMARY real use case: upload MY OWN photo fixture (not Try sample).
  // photo.jpg is the blue "Photo Sample" JPEG, distinct from the default sample.
  await t.uploadFirst(['photo.jpg']);

  // Poll until the workbench reflects THIS custom file before running.
  let sawFile = false;
  try {
    await t.page.waitForFunction(() => /photo\.jpg/i.test(document.body.innerText || ''), null, { timeout: 8000 });
    sawFile = true;
  } catch { sawFile = false; }
  const fileVal = await t.page.locator('input[type="file"]').first().inputValue().catch(() => '');
  t.note(`file input value: ${fileVal} sawFileNameInBody=${sawFile}`);
  t.assert(/photo\.jpg/i.test(fileVal) || sawFile, 'uploaded photo.jpg is loaded in the workbench');

  // Run the way a customer would: click the primary action button.
  await t.clickButton(/Photo To Sketch/i);

  // [data-wb-output] has placeholder text, so waitSettled can false-positive.
  // Poll for the real result: download anchor and/or the sketch render meta text.
  let hasDownload = false;
  try {
    await t.page.waitForFunction(() => {
      const anchors = [...document.querySelectorAll('a')];
      const hasLink = anchors.some((a) => (/download/i.test(a.textContent || '') || /sketch/i.test(a.getAttribute('download') || a.textContent || '')) && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      const hasMeta = /Pencil-sketch render/i.test(document.body.innerText || '');
      return hasLink || hasMeta;
    }, null, { timeout: 25000 });
    hasDownload = true;
  } catch { hasDownload = false; }
  const settled = await t.waitSettled(5000);
  t.note(`settled: ${settled.kind} hasResult=${hasDownload} output=${(settled.output || '').slice(0, 300)}`);
  t.assert(hasDownload, 'tool produced a sketch result (download link or render meta) after Photo To Sketch');

  const err = await t.errorText();
  t.assert(!err, `no tool error${err ? `: ${err}` : ''}`);

  const outText = await t.outputText().catch(() => '');
  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  t.note(`outputText: ${outText.slice(0, 300)}`);
  t.assert(/Pencil-sketch render|grayscale color-dodge/i.test(bodyAfter) || /sketch/i.test(outText),
    'result text mentions pencil-sketch render (grayscale color-dodge)');

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (!saved.length) return;

  const dl = saved[0];
  t.assert(dl.bytes > 500, `download non-empty (${dl.bytes} bytes)`);
  t.assert(dl.magic === 'png', `download magic is png (got ${dl.magic})`);
  t.assert(dl.name === 'photo-sketch.png', `download filename derived from uploaded photo.jpg: ${dl.name}`);

  // Semantic verification: dims preserved and output is truly grayscale (R==G==B),
  // which is the defining property of the pencil-sketch render, and differs from the colour photo.
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'photo-to-sketch', dl.name);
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
    let nonGray = 0, total = 0, sumDiff = 0, colorfulOrig = 0;
    for (let i = 0; i < out.data.length; i += 4) {
      total++;
      if (!(out.data[i] === out.data[i+1] && out.data[i+1] === out.data[i+2])) nonGray++;
      sumDiff += Math.abs(out.data[i] - orig.data[i]);
      if (!(orig.data[i] === orig.data[i+1] && orig.data[i+1] === orig.data[i+2])) colorfulOrig++;
    }
    return { origW: orig.w, origH: orig.h, outW: out.w, outH: out.h, total, nonGray, colorfulOrig, meanAbsDiffR: sumDiff / Math.max(1, total) };
  }, [origB64, outB64]);
  t.note(`metrics: ${JSON.stringify(metrics)}`);

  t.assert(metrics.outW === metrics.origW && metrics.outH === metrics.origH,
    `output dimensions preserved ${metrics.outW}x${metrics.outH} vs original ${metrics.origW}x${metrics.origH}`);
  t.assert(metrics.nonGray === 0, `sketch output is fully grayscale (non-gray pixels=${metrics.nonGray}/${metrics.total})`);
  t.assert(metrics.colorfulOrig > metrics.total * 0.5, `original photo was colourful (${metrics.colorfulOrig}/${metrics.total} non-gray), so grayscale proves conversion`);
  t.assert(metrics.meanAbsDiffR > 1, `sketch pixels differ from original photo (mean|dR|=${metrics.meanAbsDiffR.toFixed(2)})`);
}
