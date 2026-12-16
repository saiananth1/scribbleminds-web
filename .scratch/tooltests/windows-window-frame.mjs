import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/Windows Window Frame/i.test(h), `heading mentions Windows Window Frame: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file upload control present (count=${fileCount})`);

  const titleLoc = t.page.locator('input[name="title"]').first();
  t.assert(await titleLoc.count() > 0, 'title text input present (name=title)');

  const actionBtn = t.page.getByRole('button', { name: /Windows Window Frame/i });
  t.assert(await actionBtn.count() > 0, 'Windows Window Frame action button present');

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Screenshot in a Windows-style title bar/i.test(bodyText), 'page describes Windows-style title bar');

  // PRIMARY real use case: own fixture (sample2.png 300x220, distinct from sample.png
  // 480x300) with a realistic custom window title (default is "Scribbleminds").
  const CUSTOM_TITLE = 'Quarterly Sales Report Draft';
  await t.uploadFirst(['sample2.png']);
  await t.fill('title', CUSTOM_TITLE);
  const titleVal = await titleLoc.inputValue().catch(() => '');
  t.note(`title after fill: ${titleVal}`);
  t.assert(titleVal === CUSTOM_TITLE, `custom title set (got "${titleVal}")`);
  await t.page.waitForTimeout(300);

  await t.clickButton(/Windows Window Frame/i);

  // [data-wb-output] may start with placeholder text, so waitSettled can
  // false-positive. Poll specifically for a blob download anchor instead.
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
  t.assert(hasDownload, 'tool produced a download result link after Windows Window Frame click');

  const err = await t.errorText();
  t.assert(!err, `no tool error${err ? `: ${err}` : ''}`);

  const outText = await t.outputText().catch(() => '');
  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  t.note(`outputText: ${outText.slice(0, 300)}`);
  t.assert(/Windows window frame rendered/i.test(bodyAfter) || /Windows window frame rendered/i.test(outText),
    'result text says Windows window frame rendered');

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (!saved.length) return;

  const dl = saved[0];
  t.assert(dl.bytes > 1000, `download non-empty (${dl.bytes} bytes)`);
  t.assert(dl.magic === 'png', `download magic is png (got ${dl.magic})`);
  t.assert(/sample2-windows-window-frame\.png$/i.test(dl.name), `download filename derived from uploaded sample2.png: ${dl.name}`);

  // PNG IHDR dimensions from the saved file bytes (no browser needed).
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'windows-window-frame', dl.name);
  const dlBuf = fs.readFileSync(dlPath);
  const pngW = dlBuf.readUInt32BE(16);
  const pngH = dlBuf.readUInt32BE(20);
  t.note(`png IHDR: ${pngW}x${pngH}`);
  // Input sample2.png is 300x220; frame adds pad*2=56 width and pad*2+barH=100 height.
  t.assert(pngW === 356 && pngH === 320, `framed dimensions 356x320 = 300+56 x 220+100 (got ${pngW}x${pngH})`);

  // Semantic pixel verification in-browser: bar colour, rounded transparent
  // corner, inner image matching the uploaded original at the frame offset
  // (pad=28, pad+barH=72), and dark title / window-control glyphs.
  const outB64 = dlBuf.toString('base64');
  const origB64 = fs.readFileSync(path.join(t.fixtures, 'sample2.png')).toString('base64');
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
    const px = (img, x, y) => { const i = (y * img.w + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]]; };
    const darkIn = (img, x0, x1, y0, y1) => {
      let n = 0;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const [r, g, b] = px(img, x, y);
        if (r < 90 && g < 90 && b < 90) n++;
      }
      return n;
    };
    const innerOut = px(out, 28 + 20, 72 + 20);
    const innerOrig = px(orig, 20, 20);
    return {
      origW: orig.w, origH: orig.h, outW: out.w, outH: out.h,
      corner: px(out, 2, 2),
      bar: px(out, 100, 10),
      innerOut, innerOrig,
      innerMatch: innerOut.every((v, i) => Math.abs(v - innerOrig[i]) <= 2),
      titleDark: darkIn(out, 60, 296, 48, 70),
      controlsDark: darkIn(out, 275, 340, 48, 70),
    };
  }, [origB64, outB64]);
  t.note(`metrics: ${JSON.stringify(metrics)}`);

  t.assert(metrics.outW === 356 && metrics.outH === 320, `browser-decoded output is 356x320 (got ${metrics.outW}x${metrics.outH})`);
  t.assert(metrics.corner[3] === 0, `rounded corner pixel transparent at (2,2) alpha=${metrics.corner[3]}`);
  // Title bar band #d4d4d8 = (212,212,216) at y=10.
  t.assert(Math.abs(metrics.bar[0] - 212) <= 4 && Math.abs(metrics.bar[1] - 212) <= 4 && Math.abs(metrics.bar[2] - 216) <= 4,
    `title bar pixel is #d4d4d8 at (100,10) (got ${metrics.bar.slice(0, 3).join(',')})`);
  t.assert(metrics.innerMatch, `inner image pixel at frame offset (48,92) matches original (20,20): out=${metrics.innerOut.join(',')} orig=${metrics.innerOrig.join(',')}`);
  t.assert(metrics.titleDark > 20, `custom title glyphs drawn in title band (dark pixels=${metrics.titleDark})`);
  t.assert(metrics.controlsDark > 3, `window control glyphs (minimize/maximize/close) drawn at right (dark pixels=${metrics.controlsDark})`);
}
