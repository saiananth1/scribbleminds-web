import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/hue shift/i.test(h || ''), `heading is Hue Shift (got: ${h})`);

  // Inspect controls as a customer would see them
  const controls = await t.page.evaluate(() => {
    const describe = (el) => ({
      tag: el.tagName,
      type: el.getAttribute('type') || '',
      name: el.getAttribute('name') || '',
      accept: el.getAttribute('accept') || '',
      value: el.value || '',
      label: (el.labels && el.labels[0] ? el.labels[0].textContent.trim() : '') || el.getAttribute('aria-label') || '',
    });
    return {
      inputs: [...document.querySelectorAll('input, select, textarea')].map(describe),
      buttons: [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean).slice(0, 20),
    };
  }).catch((e) => ({ inputs: [], buttons: [], error: String(e) }));
  t.note(`controls: ${JSON.stringify(controls)}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  // PRIMARY real use case: upload realistic photo fixture (solid blue #2251ff with text)
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(600);

  // Custom setting (distinct from default 90): 180 degrees
  let filled = false;
  try {
    await t.fill('degrees', '180');
    filled = true;
  } catch (e) {
    t.note(`t.fill('degrees') failed: ${e.message}; trying number input fallback`);
  }
  if (!filled) {
    const num = t.page.locator('input[type="number"]').first();
    t.assert(await num.count() > 0, 'fallback number input for degrees present');
    await num.fill('180');
  }
  await t.page.waitForTimeout(300);
  const degVal = await t.page.evaluate(() => {
    const byName = document.querySelector('input[name="degrees"], input[type="number"]');
    return byName ? byName.value : '';
  }).catch(() => '');
  t.note(`degrees value after fill: ${degVal}`);
  t.assert(degVal === '180', `degrees custom value 180 applied (got: ${degVal})`);

  // Run the tool the way a customer would
  let clicked = false;
  try {
    await t.clickButton(/hue shift/i);
    clicked = true;
  } catch (e) {
    t.note(`clickButton(/hue shift/i) failed: ${e.message}`);
  }
  t.assert(clicked, 'primary Hue Shift button clicked');

  // Poll until output reflects OUR custom input (hue180), not a placeholder/default
  let out = '';
  let err = '';
  let downloadReady = false;
  const deadline = Date.now() + 40000;
  while (Date.now() < deadline) {
    out = await t.page.evaluate(() => {
      // Meta (filename/dimensions) lives in [data-wb-meta], sibling of the output stage.
      const meta = document.querySelector('[data-wb-meta]');
      const o = document.querySelector('[data-wb-output]');
      const dlName = [...document.querySelectorAll('a[download]')].map((a) => a.getAttribute('download') || '').join(' ');
      return [meta ? meta.textContent || '' : '', o ? o.textContent || '' : '', dlName].join(' ').trim();
    }).catch(() => '');
    err = await t.errorText().catch(() => '');
    downloadReady = await t.page.evaluate(() => {
      return [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    if (err) break;
    if (/hue180/i.test(out) && downloadReady) break;
    if (/hue180/i.test(out)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output after run: ${out.slice(0, 300)} | error: ${err} | downloadReady: ${downloadReady}`);
  t.assert(!err, `no tool error${err ? `: ${err}` : ''}`);
  t.assert(/hue180/i.test(out), `output reflects custom 180-degree shift (hue180 in output: "${out.slice(0, 200)}")`);
  t.assert(/photo-hue180\.png/i.test(out), 'output meta names photo-hue180.png');
  t.assert(downloadReady, 'download link present after run');

  // Capture the actual download
  const dlClicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${dlClicked}`);
  await t.page.waitForTimeout(800);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 0, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'png', `download magic is png (got: ${d.magic})`);
    t.assert(/hue180/i.test(d.name), `download filename reflects 180-degree shift (${d.name})`);
  }

  // Semantic check: 180-deg hue-rotate of blue photo (#2251ff, B>R) should make R>B
  // Decode the downloaded PNG in-page and sample a corner pixel (away from text).
  if (saved.length && saved[0].bytes > 0) {
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'hue-shift', saved[0].name);
    let pixel = null;
    try {
      const b64 = fs.readFileSync(dlPath).toString('base64');
      pixel = await t.page.evaluate(async (b64) => {
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const blob = new Blob([bytes], { type: 'image/png' });
        const url = URL.createObjectURL(blob);
        const img = new Image();
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const corner = ctx.getImageData(8, 8, 1, 1).data;
        URL.revokeObjectURL(url);
        return { w: canvas.width, h: canvas.height, r: corner[0], g: corner[1], b: corner[2] };
      }, b64);
    } catch (e) {
      t.note(`pixel decode failed: ${e.message}`);
    }
    t.note(`output corner pixel (8,8): ${JSON.stringify(pixel)}`);
    t.assert(!!pixel, 'downloaded PNG decodes in browser');
    if (pixel) {
      t.assert(pixel.w === 320 && pixel.h === 200, `output dimensions preserved 320x200 (got ${pixel.w}x${pixel.h})`);
      // Original corner is blue: rgb(34,81,255) B>>R. Hue+180 => orange-ish, R>B.
      t.assert(pixel.r > pixel.b, `hue rotated: R(${pixel.r}) > B(${pixel.b}) at blue corner (was B>>R)`);
    }
  }
}
