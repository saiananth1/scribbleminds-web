import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/gamma correction/i.test(h), `heading mentions Gamma Correction: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file upload control present (count=${fileCount})`);

  // input may be named gamma (field id). Probe names for note.
  const inputInfo = await t.page.evaluate(() => {
    return [...document.querySelectorAll('input')].map((el) => ({
      type: el.type, name: el.name || '', id: el.id || '', value: el.value,
      placeholder: el.placeholder || '',
    }));
  }).catch(() => []);
  t.note(`inputs: ${JSON.stringify(inputInfo)}`);

  const gammaLoc = t.page.locator('input[name="gamma"]').first();
  const hasGamma = (await gammaLoc.count()) > 0;
  t.assert(hasGamma, 'gamma number input present (name=gamma)');
  if (!hasGamma) return;

  const bodyBefore = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/gamma/i.test(bodyBefore), 'page labels/uploads gamma control in body text');

  const runBtn = t.page.getByRole('button', { name: /Gamma Correction/i });
  t.assert((await runBtn.count()) > 0, 'primary "Gamma Correction" button present');

  // PRIMARY real use case: own photo fixture + custom gamma 2.2 (default is 1.4)
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(500);
  await t.fill('gamma', '2.2');
  const gammaVal = await gammaLoc.inputValue().catch(() => '');
  t.note(`gamma after fill: ${gammaVal}`);
  t.assert(gammaVal === '2.2', `custom gamma 2.2 set (got "${gammaVal}")`);

  await t.clickButton(/Gamma Correction/i);

  // Poll until output reflects our custom input (photo-gamma.png), not placeholder.
  let hasResult = false;
  try {
    await t.page.waitForFunction(() => {
      const body = document.body ? document.body.innerText : '';
      const anchors = [...document.querySelectorAll('a')];
      const hasDl = anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      return hasDl && /photo-gamma\.png/.test(body);
    }, null, { timeout: 20000 });
    hasResult = true;
  } catch { hasResult = false; }
  const settled = await t.waitSettled(5000);
  t.note(`settled: ${settled.kind} hasResult=${hasResult} output=${(settled.output || '').slice(0, 300)}`);
  t.assert(hasResult, 'tool produced photo-gamma.png download result after Gamma Correction click');

  const err = await t.errorText();
  t.assert(!err, `no tool error${err ? `: ${err}` : ''}`);

  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/photo-gamma\.png/.test(bodyAfter), 'result text mentions photo-gamma.png output filename');
  t.assert(/320\s*×\s*200|320\s*x\s*200/i.test(bodyAfter), 'output meta shows preserved 320x200 dimensions');

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (!saved.length) return;

  const dl = saved[0];
  t.assert(dl.bytes > 500, `download non-empty (${dl.bytes} bytes)`);
  t.assert(dl.magic === 'png', `download magic is png (got ${dl.magic})`);
  t.assert(/photo-gamma\.png$/i.test(dl.name), `download filename is photo-gamma.png (got ${dl.name})`);

  // Semantic verification: gamma 2.2 LUT applied to background pixel.
  // photo.jpg background is #2251ff = (34,81,255). Expected after gamma 2.2:
  // 255*(v/255)^(1/2.2) -> R~102, G~151, B=255. Compute expected from measured orig pixel.
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'gamma-correction', dl.name);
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
    function px(img, x, y) {
      const i = (y * img.w + x) * 4;
      return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]];
    }
    // average a few background corner pixels (avoid text at ~28,100)
    function avgBg(img) {
      const pts = [[5, 5], [10, 5], [5, 190], [310, 5], [310, 190], [160, 185]];
      const sums = [0, 0, 0];
      for (const [x, y] of pts) {
        const p = px(img, x, y);
        sums[0] += p[0]; sums[1] += p[1]; sums[2] += p[2];
      }
      return sums.map((s) => s / pts.length);
    }
    return {
      origW: orig.w, origH: orig.h, outW: out.w, outH: out.h,
      origBg: avgBg(orig), outBg: avgBg(out),
      origCorner: px(orig, 5, 5), outCorner: px(out, 5, 5),
    };
  }, [origB64, outB64]);
  t.note(`metrics: ${JSON.stringify(metrics)}`);

  t.assert(metrics.outW === metrics.origW && metrics.outH === metrics.origH,
    `output dimensions preserved ${metrics.outW}x${metrics.outH} vs original ${metrics.origW}x${metrics.origH}`);

  const gamma = 2.2;
  const expected = metrics.origBg.map((v) => Math.round(255 * Math.pow(v / 255, 1 / gamma)));
  t.note(`expected bg from orig ${JSON.stringify(metrics.origBg)} at gamma 2.2: ${JSON.stringify(expected)} outBg=${JSON.stringify(metrics.outBg)}`);

  for (let c = 0; c < 3; c++) {
    const diff = Math.abs(metrics.outBg[c] - expected[c]);
    t.assert(diff <= 10, `channel ${c} matches gamma 2.2 LUT: out=${metrics.outBg[c].toFixed(1)} expected=${expected[c]} diff=${diff.toFixed(1)}`);
  }
  t.assert(metrics.outBg[0] > metrics.origBg[0] + 25,
    `red midtone brightened: orig=${metrics.origBg[0].toFixed(1)} out=${metrics.outBg[0].toFixed(1)} (+${(metrics.outBg[0] - metrics.origBg[0]).toFixed(1)})`);
  t.assert(metrics.outBg[1] > metrics.origBg[1] + 20,
    `green midtone brightened: orig=${metrics.origBg[1].toFixed(1)} out=${metrics.outBg[1].toFixed(1)} (+${(metrics.outBg[1] - metrics.origBg[1]).toFixed(1)})`);
  t.assert(Math.abs(metrics.outBg[2] - metrics.origBg[2]) <= 10,
    `blue saturated channel ~unchanged: orig=${metrics.origBg[2].toFixed(1)} out=${metrics.outBg[2].toFixed(1)}`);
}
