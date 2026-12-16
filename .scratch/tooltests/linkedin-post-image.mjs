import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/linkedin.*post image/i.test(h), `heading mentions LinkedIn Post Image: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file upload control present (count=${fileCount})`);

  const modeLoc = t.page.locator('select[name="mode"]').first();
  t.assert(await modeLoc.count() > 0, 'mode select present (name=mode)');
  const modeOptions = await modeLoc.locator('option').evaluateAll((els) => els.map((e) => e.value)).catch(() => []);
  t.note(`mode options: ${JSON.stringify(modeOptions)}`);
  t.assert(modeOptions.includes('cover') && modeOptions.includes('fit'), `mode offers cover and fit: ${modeOptions.join(',')}`);

  const bgLoc = t.page.locator('input[name="background"]').first();
  t.assert(await bgLoc.count() > 0, 'background color input present (name=background)');

  const runBtn = t.page.getByRole('button', { name: /Linkedin Post Image/i });
  t.assert(await runBtn.count() > 0, 'primary Linkedin Post Image run button present');

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/1200\s*[×x]\s*627/.test(bodyText), 'page labels LinkedIn size 1200x627');
  t.note(`initial mode: ${await modeLoc.inputValue().catch(() => '?')} background: ${await bgLoc.inputValue().catch(() => '?')}`);

  // PRIMARY real use case: own photo (320x200 JPG), custom mode=fit (default cover)
  // and custom LinkedIn-blue background (default #ffffff).
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(500);

  await t.fill('mode', 'fit');
  const modeVal = await modeLoc.inputValue().catch(() => '');
  t.note(`mode after fill: ${modeVal}`);
  t.assert(modeVal === 'fit', `custom mode fit set (got "${modeVal}")`);

  try {
    await t.fill('background', '#0a66c2');
  } catch (e) {
    t.note(`fill background failed (${String(e).slice(0, 120)}); setting via evaluate`);
    await t.page.evaluate(() => {
      const el = document.querySelector('input[name="background"]');
      if (el) {
        el.value = '#0a66c2';
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
  }
  const bgVal = (await bgLoc.inputValue().catch(() => '')).toLowerCase();
  t.note(`background after set: ${bgVal}`);
  t.assert(bgVal === '#0a66c2', `custom background #0a66c2 set (got "${bgVal}")`);

  await t.clickButton(/Linkedin Post Image/i);

  // Meta text lives in [data-wb-meta], preview/download in [data-wb-output]/anchors.
  // Poll until output reflects OUR input: resized 320x200 -> 1200x627 (fit) for photo.jpg.
  let outText = '';
  let hasDownload = false;
  const readMeta = async () => t.page.evaluate(() => {
    const meta = document.querySelector('[data-wb-meta]');
    const out = document.querySelector('[data-wb-output]');
    return `${meta ? meta.textContent || '' : ''} ${out ? out.textContent || '' : ''}`.trim();
  }).catch(() => '');
  try {
    await t.page.waitForFunction(() => {
      const meta = document.querySelector('[data-wb-meta]');
      const out = document.querySelector('[data-wb-output]');
      const txt = `${meta ? meta.textContent || '' : ''} ${out ? out.textContent || '' : ''}`;
      const anchors = [...document.querySelectorAll('a')];
      const dl = anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      return dl && /1200/.test(txt) && /627/.test(txt);
    }, null, { timeout: 25000 });
    hasDownload = true;
  } catch { hasDownload = false; }
  const settled = await t.waitSettled(5000);
  t.note(`settled: ${settled.kind} hasDownloadLink=${hasDownload}`);

  for (let i = 0; i < 20; i++) {
    outText = await readMeta();
    if (!outText) outText = await t.outputText().catch(() => '');
    if (/fit/.test(outText) && /1200/.test(outText)) break;
    await t.page.waitForTimeout(500);
  }
  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  t.note(`outputText: ${outText.slice(0, 300)}`);
  t.assert(hasDownload, 'tool produced a download result link after run');
  const err = await t.errorText();
  t.assert(!err, `no tool error${err ? `: ${err}` : ''}`);
  t.assert(/1200/.test(outText) && /627/.test(outText), `output meta reports target 1200x627: ${outText.slice(0, 200)}`);
  t.assert(/320/.test(outText) && /200/.test(outText), `output meta reports source 320x200 from uploaded photo.jpg: ${outText.slice(0, 200)}`);
  t.assert(/fit/.test(outText), `output meta reports custom fit mode: ${outText.slice(0, 200)}`);
  t.assert(/LinkedIn/i.test(outText) || /Linkedin/i.test(bodyAfter), 'result labelled as LinkedIn post image');

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (!saved.length) return;

  const dl = saved[0];
  t.assert(dl.bytes > 500, `download non-empty (${dl.bytes} bytes)`);
  t.assert(dl.magic === 'png', `download magic is png (got ${dl.magic})`);
  t.assert(/1200x627\.png$/i.test(dl.name), `download filename indicates 1200x627 PNG: ${dl.name}`);
  t.assert(/^photo-1200x627\.png$/i.test(dl.name), `download derived from uploaded photo.jpg: ${dl.name}`);

  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'linkedin-post-image', dl.name);
  const buf = fs.readFileSync(dlPath);
  // PNG IHDR: width at offset 16, height at 20, big-endian
  const pngW = buf.readUInt32BE(16);
  const pngH = buf.readUInt32BE(20);
  t.note(`PNG IHDR: ${pngW}x${pngH}`);
  t.assert(pngW === 1200 && pngH === 627, `download PNG dimensions exactly 1200x627 (got ${pngW}x${pngH})`);

  // Semantic in-browser check: fit-mode side bars must be our custom #0a66c2.
  // photo 320x200 fit into 1200x627 => scaled 1003x627, x-offset ~98, so (5,5) is background.
  const outB64 = buf.toString('base64');
  const metrics = await t.page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: 'image/png' });
    const bmp = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width; canvas.height = bmp.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0);
    const corner = ctx.getImageData(5, 5, 1, 1).data;
    const rightBar = ctx.getImageData(bmp.width - 6, 5, 1, 1).data;
    const centre = ctx.getImageData(Math.floor(bmp.width / 2), Math.floor(bmp.height / 2), 1, 1).data;
    return {
      w: bmp.width, h: bmp.height,
      corner: [corner[0], corner[1], corner[2], corner[3]],
      rightBar: [rightBar[0], rightBar[1], rightBar[2], rightBar[3]],
      centre: [centre[0], centre[1], centre[2], centre[3]],
    };
  }, outB64);
  t.note(`metrics: ${JSON.stringify(metrics)}`);
  t.assert(metrics.w === 1200 && metrics.h === 627, `decoded output dimensions 1200x627 (got ${metrics.w}x${metrics.h})`);
  // #0a66c2 = rgb(10,102,194)
  const nearBg = (px) => Math.abs(px[0] - 10) <= 3 && Math.abs(px[1] - 102) <= 3 && Math.abs(px[2] - 194) <= 3;
  t.assert(nearBg(metrics.corner), `fit left bar pixel is custom #0a66c2 (got rgb(${metrics.corner.slice(0, 3).join(',')}))`);
  t.assert(nearBg(metrics.rightBar), `fit right bar pixel is custom #0a66c2 (got rgb(${metrics.rightBar.slice(0, 3).join(',')}))`);
}
