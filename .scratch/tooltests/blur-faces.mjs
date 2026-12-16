import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/blur faces/i.test(h), `heading mentions Blur faces: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file upload control present (count=${fileCount})`);

  // Primary button appears after upload (verified on 1st run: count=0 before, present after)
  const blurBtnCountBefore = await t.page.getByRole('button', { name: /Blur faces/i }).count();
  t.note(`Blur faces button count before upload: ${blurBtnCountBefore}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Blur strength/i.test(bodyText), 'page labels Blur strength control');
  t.assert(/Left edge/i.test(bodyText), 'page labels Left edge control');

  // --- Create OUR OWN realistic custom input in-page (not a canned fixture) ---
  // A 480x300 "photo" with a face (eyes/mouth/text) in the upper-middle and a
  // licence-plate-like badge in the lower-right, so two blur boxes have high
  // contrast content to actually blur. Saved to fixtures then uploaded.
  const customB64 = await t.page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 480; canvas.height = 300;
    const ctx = canvas.getContext('2d');
    // sky / background gradient
    const grad = ctx.createLinearGradient(0, 0, 0, 300);
    grad.addColorStop(0, '#7db3e8');
    grad.addColorStop(1, '#dceefb');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 480, 300);
    // ground
    ctx.fillStyle = '#5da85f'; ctx.fillRect(0, 250, 480, 50);
    // face centred ~216,110 (inside first box 120..312 x 45..180)
    ctx.fillStyle = '#f2c79b';
    ctx.beginPath(); ctx.ellipse(216, 112, 72, 58, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#222222';
    ctx.beginPath(); ctx.arc(192, 98, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(240, 98, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#222222'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(216, 118, 26, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.fillStyle = '#111827'; ctx.font = '700 20px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PRIVATE FACE', 216, 158);
    // licence plate in second box (288..432 x 180..270)
    ctx.fillStyle = '#ffffff'; ctx.fillRect(300, 192, 124, 68);
    ctx.strokeStyle = '#111827'; ctx.lineWidth = 4; ctx.strokeRect(300, 192, 124, 68);
    ctx.fillStyle = '#111827'; ctx.font = '700 22px sans-serif';
    ctx.fillText('PLATE-7741', 362, 235);
    // checker stripes on plate edges for high-frequency detail
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#111827' : '#f59e0b';
      ctx.fillRect(304 + i * 15, 196, 14, 10);
      ctx.fillRect(304 + i * 15, 246, 14, 10);
    }
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    return await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  });
  t.assert(customB64 && customB64.length > 1000, `custom image drawn in-page (b64 len=${(customB64 || '').length})`);
  const customPath = path.join(t.fixtures, 'custom-blur-faces-qa.png');
  fs.writeFileSync(customPath, Buffer.from(customB64, 'base64'));
  t.note(`custom fixture: ${customPath} bytes=${fs.statSync(customPath).size}`);

  // --- Upload custom image ---
  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(800);

  const blurBtnCount = await t.page.getByRole('button', { name: /Blur faces/i }).count();
  t.assert(blurBtnCount > 0, `Blur faces primary button present after upload (count=${blurBtnCount})`);

  // Region/strength controls should be present after upload
  for (const name of ['left', 'top', 'area-width', 'area-height', 'strength']) {
    const c = await t.page.locator(`input[name="${name}"]`).count();
    t.assert(c > 0, `field name=${name} present`);
  }

  // CUSTOM (non-default) settings: first box left25 top15 w40 h45, strength 95 (default75)
  await t.fill('left', '25');
  await t.fill('top', '15');
  await t.fill('area-width', '40');
  await t.fill('area-height', '45');
  await t.fill('strength', '95');

  // Second area ON with custom placement (default 50/50/50/50 would overflow: 60+30<=100)
  const includeSecond = t.page.getByLabel('Include second area');
  t.assert(await includeSecond.count() > 0, 'Include second area checkbox present');
  if (await includeSecond.count() > 0) await includeSecond.check();
  await t.fill('left-2', '60');
  await t.fill('top-2', '60');
  await t.fill('area-width-2', '30');
  await t.fill('area-height-2', '30');

  const vals = await t.page.evaluate(() => {
    const g = (n) => document.querySelector(`input[name="${n}"]`)?.value ?? '';
    return { left: g('left'), top: g('top'), w: g('area-width'), h: g('area-height'), strength: g('strength'), left2: g('left-2'), top2: g('top-2') };
  });
  t.note(`field values: ${JSON.stringify(vals)}`);
  t.assert(vals.left === '25' && vals.top === '15' && vals.w === '40' && vals.h === '45', `custom first area 25/15/40/45 set (got ${vals.left}/${vals.top}/${vals.w}/${vals.h})`);
  t.assert(vals.strength === '95', `custom strength 95 set (got ${vals.strength})`);
  t.assert(vals.left2 === '60' && vals.top2 === '60', `custom second area origin 60/60 set (got ${vals.left2}/${vals.top2})`);

  // --- Run tool the way a customer would ---
  await t.clickButton(/Blur faces/i);

  // Poll for real result (download blob anchor), not placeholder output text
  let hasDownload = false;
  try {
    await t.page.waitForFunction(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }, null, { timeout: 30000 });
    hasDownload = true;
  } catch { hasDownload = false; }
  const settled = await t.waitSettled(5000);
  t.note(`settled: ${settled.kind} hasDownloadLink=${hasDownload} output=${(settled.output || '').slice(0, 300)}`);
  t.assert(hasDownload, 'tool produced a download result link after Blur faces');
  const err = await t.errorText();
  t.assert(!err, `no tool error${err ? `: ${err}` : ''}`);

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  t.assert(clicked, 'download link clickable');
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (!saved.length) return;

  const dl = saved[saved.length - 1];
  t.assert(dl.bytes > 500, `download non-empty (${dl.bytes} bytes)`);
  t.assert(dl.magic === 'png', `download magic is png (got ${dl.magic})`);
  t.assert(/\.png$/i.test(dl.name), `download filename is png: ${dl.name}`);

  // --- Semantic verification: dims preserved, inside boxes changed, outside untouched ---
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'blur-faces', dl.name);
  const outB64 = fs.readFileSync(dlPath).toString('base64');
  const origB64 = fs.readFileSync(customPath).toString('base64');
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
    function regionMean(a, b, x0, y0, x1, y1) {
      let sum = 0, n = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * a.w + x) * 4;
          sum += Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]);
          n += 3;
        }
      }
      return sum / Math.max(1, n);
    }
    return {
      origW: orig.w, origH: orig.h, outW: out.w, outH: out.h,
      inside1: regionMean(orig, out, 130, 55, 300, 170),   // first box interior (face)
      inside2: regionMean(orig, out, 295, 185, 425, 265),  // second box interior (plate)
      outsideTop: regionMean(orig, out, 0, 0, 480, 35),    // above first box
      outsideBottomLeft: regionMean(orig, out, 0, 275, 150, 300), // below/left of both boxes
    };
  }, [origB64, outB64]);
  t.note(`metrics: ${JSON.stringify(metrics)}`);

  t.assert(metrics.outW === metrics.origW && metrics.outH === metrics.origH,
    `output dimensions preserved ${metrics.outW}x${metrics.outH} vs original ${metrics.origW}x${metrics.origH}`);
  t.assert(metrics.outW === 480 && metrics.outH === 300, `output is 480x300 (got ${metrics.outW}x${metrics.outH})`);
  t.assert(metrics.inside1 > 3, `first blur area changed pixels (meanAbsDiff=${metrics.inside1.toFixed(2)} > 3)`);
  t.assert(metrics.inside2 > 3, `second blur area changed pixels (meanAbsDiff=${metrics.inside2.toFixed(2)} > 3)`);
  t.assert(metrics.outsideTop < 0.5, `area above first box untouched (meanAbsDiff=${metrics.outsideTop.toFixed(3)} < 0.5)`);
  t.assert(metrics.outsideBottomLeft < 0.5, `bottom-left outside both boxes untouched (meanAbsDiff=${metrics.outsideBottomLeft.toFixed(3)} < 0.5)`);
}
