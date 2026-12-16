import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading=${heading}`);
  t.assert(/halftone generator/i.test(heading), `heading is Halftone Generator: "${heading}"`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  const cellCount = await t.page.locator('input[name="cellSize"]').count();
  t.assert(cellCount > 0, `cellSize number input present (count=${cellCount})`);
  const cellInitial = cellCount ? await t.page.locator('input[name="cellSize"]').first().inputValue().catch(() => '') : '';
  t.note(`cellSize initial=${cellInitial}`);
  t.assert(cellInitial === '10', `cellSize defaults to 10 (got "${cellInitial}")`);

  const btnCount = await t.page.getByRole('button', { name: /halftone generator/i }).count();
  const runText = await t.page.locator('button[data-run], [data-wb-run]').first().textContent().catch(() => '');
  t.note(`Halftone buttons=${btnCount} runText=${(runText || '').trim()}`);
  t.assert(btnCount > 0 || /halftone generator/i.test(runText || ''), 'primary "Halftone Generator" button present');

  const bodyText0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body0 snippet: ${bodyText0.slice(0, 300).replace(/\s+/g, ' ')}`);
  t.assert(/image|file/i.test(bodyText0), 'image/file picker label visible');
  t.assert(/download/i.test(bodyText0), 'page mentions downloading the result');

  // PRIMARY real use case with OWN realistic input (not Try sample):
  // upload gradient sample.png (480x300) and set custom cellSize=14 for bold comic dots.
  const srcPath = path.join(t.fixtures, 'sample.png');
  const src = fs.readFileSync(srcPath);
  t.assert(src[0] === 0x89 && src[1] === 0x50 && src[2] === 0x4e && src[3] === 0x47, 'fixture sample.png has PNG magic');
  const srcW = src.readUInt32BE(16);
  const srcH = src.readUInt32BE(20);
  t.note(`source PNG ${srcW}x${srcH}, ${src.length} bytes`);
  t.assert(srcW === 480 && srcH === 300, `source sample.png is 480x300 (got ${srcW}x${srcH})`);

  await t.uploadFirst(['sample.png']);
  await t.page.waitForTimeout(800);
  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload mentions sample.png: ${/sample\.png/i.test(bodyAfter)}`);

  const CUSTOM_CELL = '14';
  await t.fill('cellSize', CUSTOM_CELL);
  const cellAfter = await t.page.locator('input[name="cellSize"]').first().inputValue().catch(() => '');
  t.assert(cellAfter === CUSTOM_CELL, `cellSize set to custom ${CUSTOM_CELL} (got "${cellAfter}")`);

  // Run the tool the way a customer would
  try {
    await t.clickButton(/Halftone Generator/);
  } catch (e) {
    t.note(`normal click blocked (${String(e).slice(0, 160)}), retrying force click on run button`);
    await t.page.locator('button[data-run], [data-wb-run]').first().click({ force: true, timeout: 10000 });
  }

  // Poll ourselves: harness waitSettled may false-positive on placeholder output.
  let settledKind = 'timeout';
  let settledError = '';
  let combined = '';
  for (let i = 0; i < 60; i++) {
    const errNow = await t.errorText().catch(() => '');
    combined = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const meta = (document.querySelector('[data-wb-meta]')?.textContent || '').trim();
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && a.hasAttribute('download'));
      const hasImg = !!document.querySelector('[data-wb-output] img');
      return `${meta}\n${out ? out.textContent || '' : ''}\nimg=${hasImg} dl=${hasDl}`;
    }).catch(() => '');
    if (/Halftone rendered with 14px cells/i.test(combined)) { settledKind = 'output'; break; }
    if (errNow && i > 5) { settledKind = 'error'; settledError = errNow; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled(polled)=${settledKind} error=${settledError} combined=${combined.slice(0, 400).replace(/\s+/g, ' ')}`);
  if (settledKind === 'error') {
    t.assert(false, `tool error: ${settledError}`);
    return;
  }
  t.assert(settledKind === 'output', 'halftone produced output with "Halftone rendered with 14px cells" meta (reflects custom cellSize=14)');
  t.assert(/Halftone rendered with 14px cells\./.test(combined), 'output meta says Halftone rendered with 14px cells.');

  // Semantic pixel check: implementation renders white paper (#ffffff) with dark dots (#051c2c).
  // Preview should be essentially only white, exact dot colour, and antialiased blends of the two.
  const pixelInfo = await t.page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('[data-wb-output] img')];
    let img = imgs[imgs.length - 1];
    if (!img) {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || '') && (x.getAttribute('href') || '').startsWith('blob:'));
      if (!a) return { ok: false, reason: 'no preview img or blob download' };
      img = new Image();
      img.src = a.getAttribute('href');
      try { await img.decode(); } catch { return { ok: false, reason: 'blob decode failed' }; }
    } else {
      if (!img.complete || !img.naturalWidth) await new Promise((r) => { img.onload = r; img.onerror = r; setTimeout(r, 3000); });
    }
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return { ok: false, reason: 'preview not loaded' };
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, w, h).data;
    let sampled = 0, whiteExact = 0, darkExact = 0, nearBW = 0, colorful = 0;
    for (let i = 0; i < data.length; i += 4) {
      sampled++;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (r === 255 && g === 255 && b === 255) whiteExact++;
      if (r === 5 && g === 28 && b === 44) darkExact++;
      // Blend of #051c2c and white lies on a line: g-r ~ (1-t)*23, b-g ~ (1-t)*16, all channels monotonic r<=g<=b-ish.
      // Count as near-B/W if close to white, close to dark, or a plausible blend (channel spread small).
      const spread = Math.max(r, g, b) - Math.min(r, g, b);
      // Max spread for any white/#051c2c blend is 44-5=39 (at pure dot colour); original blue gradient spread is ~220.
      if (spread <= 45) nearBW++;
      else colorful++;
    }
    return {
      ok: true, w, h, sampled, whiteExact, darkExact, nearBW, colorful,
      whiteFrac: sampled ? whiteExact / sampled : 0,
      darkFrac: sampled ? darkExact / sampled : 0,
      nearFrac: sampled ? nearBW / sampled : 0,
    };
  }).catch((e) => ({ ok: false, reason: String(e).slice(0, 300) }));
  t.note(`pixel check: ${JSON.stringify(pixelInfo)}`);
  t.assert(!!pixelInfo.ok, `preview pixel check ran (${pixelInfo.reason || 'ok'})`);
  if (pixelInfo.ok) {
    t.assert(pixelInfo.w === 480 && pixelInfo.h === 300, `preview dimensions preserved 480x300 (got ${pixelInfo.w}x${pixelInfo.h})`);
    t.assert(pixelInfo.sampled > 10000, `sampled many pixels (${pixelInfo.sampled})`);
    t.assert(pixelInfo.whiteFrac > 0.30 && pixelInfo.whiteFrac < 0.98, `white paper present but not blank (whiteFrac=${pixelInfo.whiteFrac.toFixed(3)})`);
    t.assert(pixelInfo.darkFrac > 0.02, `exact halftone dot colour #051c2c present (darkFrac=${pixelInfo.darkFrac.toFixed(3)}, darkExact=${pixelInfo.darkExact})`);
    t.assert(pixelInfo.nearFrac > 0.95, `pixels are essentially white/dark-dot blends, not original colour (nearBW frac=${pixelInfo.nearFrac.toFixed(4)}, colorful=${pixelInfo.colorful})`);
  }

  // Download and verify magic / name / IHDR
  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(600);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (dl.length) {
    const d = dl[0];
    t.assert(d.bytes > 1000, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic}, name=${d.name})`);
    t.assert(/sample-halftone\.png$/i.test(d.name || ''), `download filename is sample-halftone.png (got ${d.name})`);
    const dlAbs = path.join(path.dirname(t.fixtures), 'downloads', 'halftone-generator', d.name);
    t.note(`downloadPath=${dlAbs} exists=${fs.existsSync(dlAbs)}`);
    if (fs.existsSync(dlAbs)) {
      const buf = fs.readFileSync(dlAbs);
      t.assert(buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a', 'download has PNG signature');
      const outW = buf.readUInt32BE(16);
      const outH = buf.readUInt32BE(20);
      t.assert(outW === 480 && outH === 300, `PNG IHDR dimensions preserved 480x300 (got ${outW}x${outH})`);
      t.assert(!buf.equals(src), 'output bytes differ from source sample.png (actually transformed)');
    } else {
      t.assert(false, `downloaded file readable on disk at ${dlAbs}`);
    }
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
}
