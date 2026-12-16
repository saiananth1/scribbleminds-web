import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/X Header Image/i.test(heading), `heading is X Header Image (got: ${heading.trim()})`);

  // Verify primary controls present
  const fileCount = await t.page.locator('input[type="file"]').count();
  const modeCount = await t.page.locator('select[name="mode"]').count();
  const bgCount = await t.page.locator('input[name="background"]').count();
  const modeAlt = modeCount || (await t.page.locator('select').count());
  t.note(`controls file=${fileCount} modeSelect=${modeCount} (anySelect=${modeAlt}) background=${bgCount}`);
  t.assert(fileCount > 0, 'file upload input present');
  t.assert(modeAlt > 0, 'mode select present');
  t.assert(bgCount > 0, 'background color input present');

  const btnCount = await t.page.getByRole('button', { name: /X Header Image/i }).count();
  t.note(`X Header Image button count: ${btnCount}`);
  t.assert(btnCount > 0, 'X Header Image action button present');

  // Dump control details for debugging notes
  const controls = await t.page.evaluate(() => {
    const els = [...document.querySelectorAll('input, select, button')].slice(0, 40);
    return els.map((el) => ({
      tag: el.tagName,
      type: el.getAttribute('type') || '',
      name: el.getAttribute('name') || '',
      id: el.id || '',
      value: el.value || '',
      text: (el.textContent || '').trim().slice(0, 80),
    }));
  }).catch((e) => ({ error: String(e) }));
  t.note(`controls: ${JSON.stringify(controls).slice(0, 1200)}`);

  await t.page.waitForTimeout(800);

  // PRIMARY real use case: upload a realistic photo fixture, Fit mode, custom background.
  // photo.jpg is 320x200 solid #2251ff with text. In fit mode to 1500x500:
  // scale = min(1500/320, 500/200)=2.5 => 800x500, centered, leaving bg bars left/right.
  const customBg = '#123456'; // rgb(18,52,86)
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(600);

  // Set mode = fit (custom, not default cover)
  try {
    await t.fill('mode', 'fit');
  } catch (e) {
    t.note(`fill mode via harness failed (${e.message}), trying select locator`);
    await t.page.locator('select[name="mode"], select').first().selectOption('fit');
  }
  // Set custom background color
  try {
    await t.fill('background', customBg);
  } catch (e) {
    t.note(`fill background via harness failed: ${e.message}`);
    try { await t.page.locator('input[name="background"], input[type="color"]').first().fill(customBg); } catch (e2) { t.note(`fallback bg fill failed: ${e2.message}`); }
  }
  await t.page.waitForTimeout(400);

  const vals = await t.page.evaluate(() => {
    const sel = document.querySelector('select[name="mode"], select');
    const bg = document.querySelector('input[name="background"]');
    const file = document.querySelector('input[type="file"]');
    return {
      mode: sel ? sel.value : '',
      background: bg ? bg.value : '',
      fileName: file && file.files && file.files[0] ? file.files[0].name : '',
      fileSize: file && file.files && file.files[0] ? file.files[0].size : 0,
    };
  }).catch(() => ({}));
  t.note(`field values after custom fill: ${JSON.stringify(vals)}`);
  t.assert(vals.fileName === 'photo.jpg', `uploaded file is photo.jpg (got: ${vals.fileName})`);
  t.assert(vals.mode === 'fit', `mode field is fit (got: ${vals.mode})`);
  t.assert((vals.background || '').toLowerCase() === customBg.toLowerCase(), `background field holds custom ${customBg} (got: ${vals.background})`);

  // Run the tool the way a customer would
  let clicked = false;
  try {
    await t.clickButton(/X Header Image/i);
    clicked = true;
  } catch (e) {
    t.note(`clickButton regex failed: ${e.message}, trying exact text`);
    await t.clickButton('X Header Image');
    clicked = true;
  }
  t.assert(clicked, 'clicked primary X Header Image button');

  // Poll until output reflects OUR custom input (320x200 -> 1500x500 fit), not any placeholder/default
  const expectedMeta = '1500×500 (fit)';
  let foundMeta = '';
  let settledInfo = null;
  for (let i = 0; i < 30; i++) {
    const txt = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return ((out ? (out.textContent || '') : '') + '\n' + (document.body ? (document.body.innerText || '') : '')).trim();
    }).catch(() => '');
    if (/resized\s+320×200\s*→\s*1500×500\s*\(fit\)/i.test(txt) || /320×200/.test(txt) && txt.includes(expectedMeta)) {
      foundMeta = txt;
      t.note(`poll ${i}: found custom meta`);
      break;
    }
    if (i === 0 || i % 5 === 0) t.note(`poll ${i} body snippet: ${txt.slice(0, 400).replace(/\s+/g, ' ')}`);
    // Also let waitSettled check for errors/downloads surface, but don't assert on it yet
    await t.page.waitForTimeout(700);
    if (i === 8) {
      // one retry click if still no custom output
      try { await t.clickButton(/X Header Image/i); t.note('re-clicked primary button at poll 8'); } catch (e) { t.note(`re-click failed: ${e.message}`); }
    }
  }
  const settled = await t.waitSettled(10000);
  settledInfo = settled;
  t.note(`waitSettled: ${JSON.stringify(settledInfo).slice(0, 500)}`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error after run${err ? `: ${err}` : ''}`);

  // Final text check (re-read after settled)
  const outText = await t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    return ((out ? (out.textContent || '') : '') + '\n' + (document.body ? (document.body.innerText || '') : '')).trim();
  }).catch(() => '');
  t.note(`output text (truncated): ${outText.slice(0, 800)}`);
  const metaText = foundMeta || outText;
  t.assert(/X header/i.test(metaText), 'output meta mentions X header');
  t.assert(/320×200/.test(metaText), 'output meta mentions source 320×200 from photo.jpg');
  t.assert(/1500×500/.test(metaText), 'output meta mentions target 1500×500');
  t.assert(/\(fit\)/.test(metaText), 'output meta mentions (fit) mode used');

  // Pixel / dimension check from preview blob (decode same image that download points to)
  async function samplePixels() {
    return t.page.evaluate(async () => {
      const anchors = [...document.querySelectorAll('a')];
      const a = anchors.find((x) => /1500x500\.png/i.test(x.textContent || '') || (x.hasAttribute('download') && /1500x500/.test(x.textContent || '')));
      let src = null;
      if (a && a.getAttribute('href')) src = a.getAttribute('href');
      const imgEl = document.querySelector('[data-wb-output] img');
      if (imgEl && imgEl.src) src = imgEl.src;
      if (!src) return null;
      const img = new Image();
      img.src = src;
      try { await img.decode(); } catch { await new Promise((res, rej) => { img.onload = res; img.onerror = rej; }); }
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const corner = ctx.getImageData(10, 10, 1, 1).data;
      const rightCorner = ctx.getImageData(img.naturalWidth - 11, 10, 1, 1).data;
      const topMid = ctx.getImageData(Math.floor(img.naturalWidth / 2), 10, 1, 1).data;
      return {
        w: img.naturalWidth, h: img.naturalHeight,
        corner: [corner[0], corner[1], corner[2]],
        rightCorner: [rightCorner[0], rightCorner[1], rightCorner[2]],
        topMid: [topMid[0], topMid[1], topMid[2]],
        srcPrefix: src.slice(0, 30),
      };
    }).catch((e) => ({ error: String(e).slice(0, 300) }));
  }

  let pixels = null;
  let lastSample = null;
  for (let i = 0; i < 15; i++) {
    lastSample = await samplePixels();
    t.note(`pixel sample ${i}: ${JSON.stringify(lastSample)}`);
    if (lastSample && lastSample.w === 1500 && lastSample.h === 500 && lastSample.corner) {
      const [r, g, b] = lastSample.corner;
      if (Math.abs(r - 18) <= 3 && Math.abs(g - 52) <= 3 && Math.abs(b - 86) <= 3) { pixels = lastSample; break; }
    }
    await t.page.waitForTimeout(600);
  }
  if (!pixels) pixels = lastSample;
  t.assert(!!pixels && pixels.w === 1500 && pixels.h === 500, `preview image dimensions 1500x500 (got: ${pixels && pixels.w}x${pixels && pixels.h})`);
  if (pixels && pixels.corner) {
    const [r, g, b] = pixels.corner;
    t.assert(Math.abs(r - 18) <= 3 && Math.abs(g - 52) <= 3 && Math.abs(b - 86) <= 3, `corner pixel matches custom background #123456 rgb(18,52,86) (got rgb(${r},${g},${b}))`);
  } else {
    t.assert(false, `corner pixel sample unavailable (got: ${JSON.stringify(pixels)})`);
  }
  if (pixels && pixels.rightCorner) {
    const [r, g, b] = pixels.rightCorner;
    t.assert(Math.abs(r - 18) <= 3 && Math.abs(g - 52) <= 3 && Math.abs(b - 86) <= 3, `right corner pixel matches custom background (got rgb(${r},${g},${b}))`);
  }

  // Download link + capture
  const linkCount = await t.page.getByRole('link', { name: /1500x500\.png/i }).count();
  t.note(`download link 1500x500 count: ${linkCount}`);
  t.assert(linkCount > 0, 'Download photo-1500x500.png link present');

  const clickedDl = await t.clickDownloadLink(/1500x500\.png/i);
  t.assert(clickedDl, 'clickDownloadLink clicked 1500x500 download link');

  let saved = await t.saveDownloads();
  if (!saved || saved.length === 0) {
    await t.clickDownloadLink();
    saved = await t.saveDownloads();
  }
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured');
  if (saved.length) {
    // Prefer the x-header file if several
    const d = saved.find((x) => /1500x500/.test(x.name)) || saved[0];
    t.assert(d.bytes > 500, `download non-trivial size >500 bytes (got ${d.bytes})`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic}, name ${d.name})`);
    t.assert(/photo-1500x500\.png/i.test(d.name), `download filename is photo-1500x500.png (got ${d.name})`);

    try {
      const p = path.join(process.cwd(), '.scratch', 'downloads', 'x-header-image', d.name);
      const buf = fs.readFileSync(p);
      const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      t.note(`saved PNG check: isPng=${isPng} IHDR ${w}x${h} bytes=${buf.length}`);
      t.assert(isPng, 'saved file has PNG signature');
      t.assert(w === 1500 && h === 500, `saved PNG IHDR dimensions 1500x500 (got ${w}x${h})`);
    } catch (e) {
      t.assert(false, `saved PNG IHDR check failed: ${String(e).slice(0, 200)}`);
    }
  }
}
