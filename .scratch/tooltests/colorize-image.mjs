import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/colorize/i.test(h), `heading mentions colorize: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file upload control present (count=${fileCount})`);

  const colorLoc = t.page.locator('input[name="color"]').first();
  t.assert(await colorLoc.count() > 0, 'color tint input present (name=color)');
  const strengthLoc = t.page.locator('input[name="strength"]').first();
  t.assert(await strengthLoc.count() > 0, 'strength input present (name=strength)');

  const btn = t.page.getByRole('button', { name: /Colorize Image/i });
  t.assert(await btn.count() > 0, 'Colorize Image button present');

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Color/i.test(bodyText) && /Strength/i.test(bodyText), 'page labels Color and Strength controls');

  // PRIMARY real use case: customer's own photo, custom warm orange tint
  // (default is blue #2251ff at 45) at strong 80% so effect is unambiguous.
  await t.uploadFirst(['photo.jpg']);

  await t.fill('color', '#ff7300');
  let colorVal = await colorLoc.inputValue().catch(() => '');
  t.note(`color after fill: ${colorVal}`);
  if (String(colorVal).toLowerCase() !== '#ff7300') {
    // color inputs sometimes reject fill() value silently; set like a picker would
    await t.page.evaluate(() => {
      const el = document.querySelector('input[name="color"]');
      if (el) {
        el.value = '#ff7300';
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    colorVal = await colorLoc.inputValue().catch(() => '');
    t.note(`color after evaluate set: ${colorVal}`);
  }
  t.assert(String(colorVal).toLowerCase() === '#ff7300', `custom tint #ff7300 set (got "${colorVal}")`);

  await t.fill('strength', '80');
  const strengthVal = await strengthLoc.inputValue().catch(() => '');
  t.note(`strength after fill: ${strengthVal}`);
  t.assert(strengthVal === '80', `custom strength 80 set (got "${strengthVal}")`);

  await t.clickButton(/Colorize Image/i);

  // Poll until output reflects OUR custom photo: a download anchor whose
  // download attribute is photo-colorized.png (meta text may not sit in
  // [data-wb-output] for this workflow — anchor is the reliable signal).
  let hasDownload = false;
  try {
    await t.page.waitForFunction(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) =>
        (a.getAttribute('download') || '') === 'photo-colorized.png' &&
        ((a.getAttribute('href') || '').startsWith('blob:') || /download/i.test(a.textContent || '')));
    }, null, { timeout: 30000 });
    hasDownload = true;
  } catch { hasDownload = false; }
  const settled = await t.waitSettled(5000);
  t.note(`settled: ${settled.kind} hasDownloadLink=${hasDownload} output=${(settled.output || '').slice(0, 300)}`);
  t.assert(hasDownload, 'tool produced download link for photo-colorized.png after Colorize Image');

  const err = await t.errorText();
  t.assert(!err, `no tool error${err ? `: ${err}` : ''}`);

  const outText = await t.outputText().catch(() => '');
  const anchorInfo = await t.page.evaluate(() => [...document.querySelectorAll('a')]
    .filter((a) => /download/i.test(a.textContent || '') || a.hasAttribute('download'))
    .map((a) => `${a.getAttribute('download') || ''}|${(a.textContent || '').trim().slice(0, 80)}`)).catch(() => []);
  t.note(`outputText: ${outText.slice(0, 300)} anchors: ${JSON.stringify(anchorInfo)}`);
  t.assert(anchorInfo.some((s) => /photo-colorized\.png/i.test(s)), `download anchor names photo-colorized.png: ${JSON.stringify(anchorInfo)}`);

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (!saved.length) return;

  const dl = saved[0];
  t.assert(dl.bytes > 500, `download non-empty (${dl.bytes} bytes)`);
  t.assert(dl.magic === 'png', `download magic is png (got ${dl.magic})`);
  t.assert(/photo-colorized\.png$/i.test(dl.name), `download filename is photo-colorized.png: ${dl.name}`);

  // Semantic verification: orange tint applied. Original photo.jpg background
  // is solid blue #2251ff (R~34,G~81,B~255) at corner (5,5), away from text.
  // After 80% 'color' composite with #ff7300, that corner must become warm:
  // high R, much lower B. Also dimensions preserved.
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'colorize-image', dl.name);
  const outB64 = fs.readFileSync(dlPath).toString('base64');
  const origB64 = fs.readFileSync(path.join(t.fixtures, 'photo.jpg')).toString('base64');
  const m = await t.page.evaluate(async ([origB64, outB64]) => {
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
    const px = (img, x, y) => { const i = (y * img.w + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2]]; };
    return {
      origW: orig.w, origH: orig.h, outW: out.w, outH: out.h,
      origCorner: px(orig, 5, 5), outCorner: px(out, 5, 5),
      origCorner2: px(orig, 310, 190), outCorner2: px(out, 310, 190),
    };
  }, [origB64, outB64]);
  t.note(`metrics: ${JSON.stringify(m)}`);
  const [oR, oG, oB] = m.outCorner;
  const [iR, , iB] = m.origCorner;
  t.assert(m.outW === m.origW && m.outH === m.origH,
    `output dimensions preserved ${m.outW}x${m.outH} vs original ${m.origW}x${m.origH}`);
  t.assert(iB > 200 && iR < 100, `original corner is blue (R=${iR},B=${iB}) - sanity check of fixture`);
  t.assert(oR > 100 && oB < 100 && oR > oB + 50,
    `corner tinted warm orange: output R=${oR},G=${oG},B=${oB} (was blue)`);
  t.assert(oR > iR + 50 && oB < iB - 100,
    `tint shifted color as expected: R ${iR}->${oR}, B ${iB}->${oB}`);
}
