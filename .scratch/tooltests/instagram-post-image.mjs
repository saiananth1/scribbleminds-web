import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/Instagram Post Image/i.test(h), `heading is Instagram Post Image: ${h.trim()}`);

  const controls = await t.page.evaluate(() => {
    const fileInputs = [...document.querySelectorAll('input[type="file"]')].map((e) => ({
      name: e.getAttribute('name'), id: e.id, accept: e.getAttribute('accept') || '',
    }));
    const selects = [...document.querySelectorAll('select')].map((e) => ({
      name: e.getAttribute('name'), id: e.id,
      options: [...e.options].map((o) => o.value), value: e.value,
    }));
    const colors = [...document.querySelectorAll('input[type="color"]')].map((e) => ({
      name: e.getAttribute('name'), id: e.id, value: e.value,
    }));
    const buttons = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    return { fileInputs, selects, colors, buttons };
  }).catch(() => ({}));
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert((controls.fileInputs || []).length > 0, 'file input present');
  t.assert((controls.buttons || []).some((b) => /Instagram Post Image/i.test(b)), `primary Instagram Post Image button present: ${(controls.buttons || []).join(' | ')}`);
  t.assert((controls.selects || []).some((s) => s.options.includes('fit') && s.options.includes('cover')), `mode select offers cover/fit: ${JSON.stringify(controls.selects)}`);
  t.assert((controls.colors || []).some((c) => c.name === 'background' || c.id === 'background'), `background color input present: ${JSON.stringify(controls.colors)}`);

  // PRIMARY CUSTOM ACTION: upload my own photo.jpg (320x200 JPEG), not Try sample.
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(800);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`afterUpload has photo.jpg=${afterUpload.includes('photo.jpg')}`);
  t.assert(/photo\.jpg/i.test(afterUpload), 'uploaded photo.jpg shown in UI');

  // Custom non-default settings: fit (default cover) + yellow background padding.
  const customBg = '#ffcc00';
  let modeSet = false;
  try {
    await t.fill('mode', 'fit');
    modeSet = true;
  } catch (e) {
    t.note(`t.fill mode failed: ${String(e).slice(0, 200)}`);
  }
  if (!modeSet) {
    await t.page.locator('select[name="mode"]').first().selectOption('fit');
  }
  try { await t.fill('background', customBg); } catch (e) { t.note(`fill background failed: ${String(e).slice(0, 200)}`); }

  const vals = await t.page.evaluate(() => ({
    mode: document.querySelector('select[name="mode"]')?.value || '',
    background: document.querySelector('input[name="background"]')?.value || document.querySelector('input[type="color"]')?.value || '',
  })).catch(() => ({}));
  t.note(`settings after fill: ${JSON.stringify(vals)}`);
  t.assert(vals.mode === 'fit', `mode set to custom fit (got ${vals.mode})`);
  t.assert((vals.background || '').toLowerCase() === customBg, `background set to custom #ffcc00 (got ${vals.background})`);

  // Run the tool the way a customer would.
  await t.clickButton(/Instagram Post Image/i);
  t.note('clicked Instagram Post Image');

  // Poll until output reflects OUR custom input: photo.jpg 320x200 -> 1080x1080 (fit).
  let out = '';
  let err = '';
  let bodyAfter = '';
  const started = Date.now();
  while (Date.now() - started < 45000) {
    out = await t.outputText().catch(() => '');
    err = await t.errorText().catch(() => '');
    bodyAfter = await t.page.locator('body').innerText().catch(() => '');
    if (err) break;
    if (/Instagram post: resized 320×200/i.test(out) || /Instagram post: resized 320×200/i.test(bodyAfter)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`outputHook: ${String(out).slice(0, 500)}`);
  t.note(`error: ${err}`);
  const combined = `${out}\n${bodyAfter}`;
  const match = combined.match(/Instagram post:[^\n]*/);
  t.note(`meta match: ${match ? match[0] : '(none)'}`);
  t.assert(!err, `no tool error (err=${err})`);
  t.assert(/Instagram post: resized 320×200\s*→\s*1080×1080 \(fit\)/i.test(combined), `output confirms photo 320x200 -> 1080x1080 (fit): ${match ? match[0] : '(missing)'}`);

  // Semantic pixel check on preview: fit mode leaves a #ffcc00 background band
  // in the letterbox area (cover would fill the whole square with the photo).
  async function samplePixels() {
    return t.page.evaluate(async () => {
      const anchors = [...document.querySelectorAll('a')];
      const a = anchors.find((x) => /1080x1080\.png/i.test(x.textContent || '') || ((x).hasAttribute('download') && /1080x1080/.test(x.textContent || '')));
      const imgEl = document.querySelector('[data-wb-output] img');
      let src = null;
      if (imgEl && imgEl.src) src = imgEl.src;
      if (!src && a && a.getAttribute('href')) src = a.getAttribute('href');
      if (!src) return null;
      const img = new Image();
      img.src = src;
      try { await img.decode(); } catch { await new Promise((res, rej) => { img.onload = res; img.onerror = rej; }); }
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const corner = ctx.getImageData(10, 10, 1, 1).data;
      const center = ctx.getImageData(Math.floor(img.naturalWidth / 2), Math.floor(img.naturalHeight / 2), 1, 1).data;
      return { w: img.naturalWidth, h: img.naturalHeight, corner: [corner[0], corner[1], corner[2]], center: [center[0], center[1], center[2]] };
    }).catch((e) => ({ error: String(e).slice(0, 200) }));
  }
  let pixels = null;
  let lastSample = null;
  for (let i = 0; i < 15; i++) {
    lastSample = await samplePixels();
    t.note(`pixel sample ${i}: ${JSON.stringify(lastSample)}`);
    if (lastSample && lastSample.corner) {
      const [r, g, b] = lastSample.corner;
      if (Math.abs(r - 255) <= 3 && Math.abs(g - 204) <= 3 && Math.abs(b - 0) <= 3) { pixels = lastSample; break; }
    }
    await t.page.waitForTimeout(600);
  }
  if (!pixels) pixels = lastSample;
  t.assert(!!pixels && pixels.w === 1080 && pixels.h === 1080, `preview image is 1080x1080 (got: ${pixels && pixels.w}x${pixels && pixels.h})`);
  if (pixels && pixels.corner) {
    const [r, g, b] = pixels.corner;
    t.assert(Math.abs(r - 255) <= 3 && Math.abs(g - 204) <= 3 && Math.abs(b - 0) <= 3, `letterbox corner pixel matches custom background #ffcc00 in fit mode (got rgb(${r},${g},${b}))`);
  } else {
    t.assert(false, `corner pixel sample unavailable (got: ${JSON.stringify(pixels)})`);
  }

  // Download and verify the actual saved file.
  const clicked = await t.clickDownloadLink(/1080x1080\.png/i);
  t.note(`clickDownloadLink(1080x1080.png): ${clicked}`);
  t.assert(clicked, 'download link for 1080x1080 png present and clickable');
  for (let i = 0; i < 20 && (!t.downloads || t.downloads.length === 0); i++) {
    await t.page.waitForTimeout(500);
  }
  let dl = await t.saveDownloads();
  if (!dl || dl.length === 0) {
    await t.clickDownloadLink();
    await t.page.waitForTimeout(800);
    dl = await t.saveDownloads();
  }
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, `at least one download captured: ${JSON.stringify(dl)}`);
  t.assert(dl.some((d) => d.bytes > 500), `download non-empty bytes>500: ${JSON.stringify(dl)}`);
  t.assert(dl.some((d) => d.magic === 'png'), `download magic is png: ${JSON.stringify(dl.map((d) => d.magic))}`);
  t.assert(dl.some((d) => /photo-1080x1080\.png/i.test(d.name)), `download named photo-1080x1080.png: ${JSON.stringify(dl.map((d) => d.name))}`);

  const name = dl.find((d) => /photo-1080x1080\.png/i.test(d.name))?.name || dl[0]?.name;
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'instagram-post-image', name || '');
  try {
    const buf = fs.readFileSync(dlPath);
    const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const w = buf.readUInt32BE(16);
    const h = buf.readUInt32BE(20);
    t.note(`saved PNG check: isPng=${isPng} IHDR ${w}x${h} bytes=${buf.length} path=${dlPath}`);
    t.assert(isPng, 'saved file has PNG signature');
    t.assert(w === 1080 && h === 1080, `saved PNG IHDR dimensions 1080x1080 (got ${w}x${h})`);
  } catch (e) {
    t.assert(false, `saved PNG IHDR check failed at ${dlPath}: ${String(e).slice(0, 200)}`);
  }
}
