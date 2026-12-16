import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/Emboss Image/i.test(h), `heading mentions Emboss Image: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file upload control present (count=${fileCount})`);

  // Primary button is exactly "Emboss Image" per registry action label
  const btnCount = await t.page.getByRole('button', { name: /Emboss Image/i }).count();
  t.assert(btnCount > 0, `Emboss Image button present (count=${btnCount})`);

  const bodyBefore = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Emboss Effect|Raised relief/i.test(bodyBefore), 'page describes emboss/raised relief');
  t.assert(/Try sample/i.test(bodyBefore), 'Try sample control present');

  // PRIMARY real use case: OWN custom upload photo.jpg (not Try sample alone)
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(600);
  const bodyAfterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload body snippet has photo: ${/photo\.jpg/i.test(bodyAfterUpload)}`);
  // file input should now hold the file
  const fileName = await t.page.locator('input[type="file"]').first().evaluate((el) => (el.files && el.files[0] ? el.files[0].name : '')).catch(() => '');
  t.note(`uploaded file name: ${fileName}`);
  t.assert(/photo\.jpg/i.test(fileName), `custom photo.jpg loaded into file input (got "${fileName}")`);

  await t.clickButton(/Emboss Image/i);

  // Poll for real result (placeholder output text exists before run, so waitSettled alone would false-positive)
  let hasDownload = false;
  try {
    await t.page.waitForFunction(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }, null, { timeout: 25000 });
    hasDownload = true;
  } catch { hasDownload = false; }
  const settled = await t.waitSettled(5000);
  t.note(`settled: ${settled.kind} hasDownloadLink=${hasDownload} output=${(settled.output || '').slice(0, 400)}`);
  t.assert(hasDownload, 'tool produced a download result link after Emboss Image');

  const err = await t.errorText();
  t.assert(!err, `no tool error${err ? `: ${err}` : ''}`);

  const outText = await t.outputText().catch(() => '');
  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  t.note(`outputText: ${outText.slice(0, 400)}`);
  t.note(`bodyAfter snippet: ${bodyAfter.slice(0, 800)}`);
  // meta format: `${filename} (${w} × ${h}).` -> photo-emboss.png (320 × 200)
  // This tool renders meta/download label outside [data-wb-output] (which was empty), so check body.
  const resultText = `${outText}\n${bodyAfter}`;
  t.assert(/photo-emboss\.png/i.test(resultText), `output/body text names photo-emboss.png`);
  t.assert(/320\s*×\s*200/i.test(resultText), `output/body text reports 320 × 200 dimensions`);

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (!saved.length) return;

  const dl = saved[0];
  t.assert(dl.bytes > 500, `download non-empty (${dl.bytes} bytes)`);
  t.assert(dl.magic === 'png', `download magic is png (got ${dl.magic})`);
  t.assert(/photo-emboss\.png$/i.test(dl.name), `download filename is photo-emboss.png (derived from photo.jpg): ${dl.name}`);

  // Semantic verification: dims preserved, pixels transformed by emboss kernel [-2,-1,0,-1,1,1,0,1,2] offset 128
  // Flat blue (#2251ff = 34,81,255) area: kernel sum = 1, so flat pixel -> (34+128, 81+128, 255+128 clamped) = (162,209,255)
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'emboss-image', dl.name);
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
    let diffSum = 0, diffN = 0;
    for (let i = 0; i < orig.w * orig.h; i++) {
      const o = i * 4;
      diffSum += Math.abs(orig.data[o] - out.data[o]) + Math.abs(orig.data[o+1] - out.data[o+1]) + Math.abs(orig.data[o+2] - out.data[o+2]);
      diffN++;
    }
    function px(img, x, y) { const o = (y*img.w+x)*4; return [img.data[o], img.data[o+1], img.data[o+2]]; }
    // corner pixel is in flat blue area (away from "Photo Sample" text at y~100)
    const cornerOrig = px(orig, 5, 5);
    const cornerOut = px(out, 5, 5);
    const cornerOut2 = px(out, 310, 185);
    // Sample a flat region avg 0..20,0..20
    let fr=[0,0,0], fg=[0,0,0], n=0;
    for (let y=0;y<20;y++) for(let x=0;x<20;x++){ const p=px(out,x,y); fr[0]+=p[0];fr[1]+=p[1];fr[2]+=p[2]; n++; }
    const flatAvg = fr.map(v=>v/n);
    return { origW: orig.w, origH: orig.h, outW: out.w, outH: out.h, meanAbsDiff: diffSum/Math.max(1,diffN), cornerOrig, cornerOut, cornerOut2, flatAvg };
  }, [origB64, outB64]);
  t.note(`metrics: ${JSON.stringify(metrics)}`);

  t.assert(metrics.outW === metrics.origW && metrics.outH === metrics.origH,
    `dimensions preserved ${metrics.outW}x${metrics.outH} vs original ${metrics.origW}x${metrics.origH} (expected 320x200)`);
  t.assert(metrics.outW === 320 && metrics.outH === 200, `output is 320x200 photo.jpg size (got ${metrics.outW}x${metrics.outH})`);
  t.assert(metrics.meanAbsDiff > 20, `emboss changed pixels substantially (meanAbsDiff=${metrics.meanAbsDiff.toFixed(2)} > 20)`);
  // Flat blue should shift by +128 (kernel sum 1): expect approx (162,209,255). Allow JPEG tolerance +-35, blue channel clamped near 255.
  const fa = metrics.flatAvg;
  t.assert(Math.abs(fa[0]-162) < 35 && Math.abs(fa[1]-209) < 35 && fa[2] > 220,
    `flat blue area embossed to ~ (162,209,255) got (${fa.map(v=>v.toFixed(1)).join(',')})`);
  t.assert(Math.abs(metrics.cornerOut[0]-metrics.cornerOrig[0]-128) < 40 || Math.abs(fa[0]-162) < 35,
    `corner pixel shifted by emboss offset: orig=${metrics.cornerOrig} out=${metrics.cornerOut}`);
}
