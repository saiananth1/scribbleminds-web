import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/OpenGraph Social Banner Maker/i.test(heading), `heading is OpenGraph Social Banner Maker (got: ${heading.trim()})`);

  // Verify primary controls are present before acting.
  const titleCount = await t.page.locator('input[name="title"]').count();
  const subtitleCount = await t.page.locator('input[name="subtitle"]').count();
  const bgCount = await t.page.locator('input[name="background"]').count();
  const renderBtnCount = await t.page.getByRole('button', { name: 'Render Banner PNG' }).count();
  t.assert(titleCount > 0, 'Headline (title) input present');
  t.assert(subtitleCount > 0, 'Subtitle / URL input present');
  t.assert(bgCount > 0, 'Background color input present');
  t.assert(renderBtnCount > 0, 'Render Banner PNG button present');

  // Let any auto-render of defaults settle so our custom render is distinguishable.
  await t.page.waitForTimeout(1200);

  // PRIMARY real use case: custom realistic blog/product announcement banner.
  const customTitle = 'Q2 Release Notes: Offline PDF Tools';
  const customSubtitle = 'Read the changelog at scribbleminds.example/changelog';
  const customBg = '#0f2a44';
  const customAccent = '#f59e0b';
  const customFg = '#ffffff';

  await t.fill('title', customTitle);
  await t.fill('subtitle', customSubtitle);
  // Color inputs: fill expects #rrggbb in Chromium.
  try { await t.fill('background', customBg); } catch (e) { t.note(`fill background failed: ${e.message}`); }
  try { await t.fill('accent', customAccent); } catch (e) { t.note(`fill accent failed: ${e.message}`); }
  try { await t.fill('foreground', customFg); } catch (e) { t.note(`fill foreground failed: ${e.message}`); }

  const vals = await t.page.evaluate(() => ({
    title: document.querySelector('input[name="title"]')?.value || '',
    subtitle: document.querySelector('input[name="subtitle"]')?.value || '',
    background: document.querySelector('input[name="background"]')?.value || '',
    accent: document.querySelector('input[name="accent"]')?.value || '',
  })).catch(() => ({}));
  t.note(`field values after fill: ${JSON.stringify(vals)}`);
  t.assert(vals.title === customTitle, `title field holds custom headline (got: ${vals.title})`);
  t.assert(vals.subtitle === customSubtitle, `subtitle field holds custom subtitle (got: ${vals.subtitle})`);
  t.assert((vals.background || '').toLowerCase() === customBg.toLowerCase(), `background field holds custom color (got: ${vals.background})`);
  t.assert((vals.accent || '').toLowerCase() === customAccent.toLowerCase(), `accent field holds custom color (got: ${vals.accent})`);

  // Run the tool the way a customer would.
  await t.clickButton('Render Banner PNG');
  await t.page.waitForTimeout(800);
  const settled = await t.waitSettled(20000);
  t.note(`settled: ${JSON.stringify(settled).slice(0, 500)}`);
  await t.page.waitForTimeout(800);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error after render${err ? `: ${err}` : ''}`);

  // Poll preview pixels until custom colors appear (handles async rerender vs auto-rendered defaults).
  async function samplePixels() {
    return t.page.evaluate(async () => {
      const anchors = [...document.querySelectorAll('a')];
      const a = anchors.find((x) => /og-banner-1200x630\.png/i.test(x.textContent || '') || (x.hasAttribute('download') && /1200x630/.test(x.textContent || '')));
      const imgEl = document.querySelector('[data-wb-output] img') || a;
      let src = null;
      if (a && a.getAttribute('href')) src = a.getAttribute('href');
      if (imgEl && imgEl.src) src = imgEl.src;
      if (!src) return null;
      const img = new Image();
      img.src = src;
      try { await img.decode(); } catch { await new Promise((res, rej) => { img.onload = res; img.onerror = rej; }); }
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const bg = ctx.getImageData(600, 30, 1, 1).data;
      const stripe = ctx.getImageData(14, 315, 1, 1).data;
      return {
        w: img.naturalWidth, h: img.naturalHeight,
        bg: [bg[0], bg[1], bg[2]],
        stripe: [stripe[0], stripe[1], stripe[2]],
        srcPrefix: src.slice(0, 20),
      };
    }).catch((e) => ({ error: String(e).slice(0, 200) }));
  }

  let pixels = null;
  let lastSample = null;
  for (let i = 0; i < 20; i++) {
    lastSample = await samplePixels();
    t.note(`pixel sample ${i}: ${JSON.stringify(lastSample)}`);
    if (lastSample && lastSample.bg) {
      const [r, g, b] = lastSample.bg;
      // #0f2a44 = 15,42,68
      if (Math.abs(r - 15) <= 3 && Math.abs(g - 42) <= 3 && Math.abs(b - 68) <= 3) { pixels = lastSample; break; }
    }
    await t.page.waitForTimeout(600);
    // If custom render hasn't appeared yet, click render once more early on.
    if (i === 3) { try { await t.clickButton('Render Banner PNG'); } catch {} }
  }
  if (!pixels) pixels = lastSample;
  t.assert(!!pixels && pixels.w === 1200 && pixels.h === 630, `preview/download image is 1200x630 (got: ${pixels && pixels.w}x${pixels && pixels.h})`);
  if (pixels && pixels.bg) {
    const [r, g, b] = pixels.bg;
    t.assert(Math.abs(r - 15) <= 3 && Math.abs(g - 42) <= 3 && Math.abs(b - 68) <= 3, `background pixel matches custom #0f2a44 (got rgb(${r},${g},${b}))`);
  } else {
    t.assert(false, `background pixel sample unavailable (got: ${JSON.stringify(pixels)})`);
  }
  if (pixels && pixels.stripe) {
    const [r, g, b] = pixels.stripe;
    // #f59e0b = 245,158,11
    t.assert(Math.abs(r - 245) <= 3 && Math.abs(g - 158) <= 3 && Math.abs(b - 11) <= 3, `accent stripe pixel matches custom #f59e0b (got rgb(${r},${g},${b}))`);
  } else {
    t.assert(false, `accent stripe pixel sample unavailable`);
  }

  // Output text should describe the rendered OG image. The meta line may live
  // outside [data-wb-output] (which holds only the preview img), so search page text.
  const outText = await t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    const wb = document.body ? (document.body.innerText || '') : '';
    return ((out ? (out.textContent || '') : '') + '\n' + wb).trim();
  }).catch(() => '');
  t.note(`output/page text (truncated): ${outText.slice(0, 600)}`);
  t.assert(/1200/.test(outText) && /630/.test(outText), `output/page text mentions 1200x630 dimensions`);
  t.assert(/Rendered 1200/.test(outText) || /1200\s*×\s*630/.test(outText), `output/page text says rendered 1200 × 630 OG image`);

  // Download link presence and capture.
  const linkCount = await t.page.getByRole('link', { name: /og-banner-1200x630\.png/i }).count();
  t.assert(linkCount > 0, 'Download og-banner-1200x630.png link present');

  const clicked = await t.clickDownloadLink(/og-banner-1200x630\.png/i);
  t.assert(clicked, 'clickDownloadLink clicked og-banner download link');

  // Fallback generic download link if specific pattern missed the event.
  let saved = await t.saveDownloads();
  if (!saved || saved.length === 0) {
    await t.clickDownloadLink();
    saved = await t.saveDownloads();
  }
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured');
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 500, `download non-trivial size >500 bytes (got ${d.bytes})`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic}, name ${d.name})`);
    t.assert(/og-banner-1200x630\.png/i.test(d.name), `download filename is og-banner-1200x630.png (got ${d.name})`);

    // Semantic PNG IHDR dimension check from the actual saved file.
    try {
      const p = path.join(process.cwd(), '.scratch', 'downloads', 'og-image-maker', d.name);
      const buf = fs.readFileSync(p);
      const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      t.note(`saved PNG check: isPng=${isPng} IHDR ${w}x${h} bytes=${buf.length}`);
      t.assert(isPng, 'saved file has PNG signature');
      t.assert(w === 1200 && h === 630, `saved PNG IHDR dimensions 1200x630 (got ${w}x${h})`);
    } catch (e) {
      t.assert(false, `saved PNG IHDR check failed: ${String(e).slice(0, 200)}`);
    }
  }
}
