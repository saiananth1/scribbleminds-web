import fs from 'node:fs';
import path from 'node:path';

function pngDims(buf) {
  if (!buf || buf.length < 24) return null;
  if (!(buf[0] === 0x89 && buf[1] === 0x50)) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

export default async function run(t) {
  await t.goto();
  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/add caption/i.test(heading), `heading mentions Add Caption: ${heading}`);

  // Controls a customer sees
  const hasFile = await t.page.locator('input[type="file"]').count();
  const hasCaption = await t.page.locator('[name="caption"]').count();
  const hasPosition = await t.page.locator('[name="position"]').count();
  const hasRun = await t.page.getByRole('button', { name: 'Add Caption' }).count();
  t.assert(hasFile > 0, 'file upload present');
  t.assert(hasCaption > 0, 'caption field [name=caption] present');
  t.assert(hasPosition > 0, 'position field [name=position] present');
  t.assert(hasRun > 0, '"Add Caption" button present');
  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/caption bar|above or below/i.test(bodyText), 'page mentions caption bar above/below');

  // PRIMARY real use case with OWN realistic input:
  // upload sample.png (480x300) and add a custom bottom caption distinct from sample default 'Captured locally offline'
  const CAPTION = 'Sunset over the harbour, Aug 2026';
  const POSITION = 'bottom';
  // sanity fixture exists
  try {
    const src = fs.readFileSync(path.join(t.fixtures, 'sample.png'));
    t.assert(src[0] === 0x89 && src[1] === 0x50, 'fixture sample.png is PNG');
    t.note(`fixture sample.png ${src.length} bytes dims ${src.readUInt32BE(16)}x${src.readUInt32BE(20)} caption="${CAPTION}"`);
  } catch (e) {
    t.note(`fixture read: ${String(e).slice(0, 200)}`);
  }

  await t.uploadFirst(['sample.png']);
  await t.page.waitForTimeout(600);
  const fileStatus = await t.page.locator('[data-wb-file-label]').first().textContent().catch(() => '');
  t.note(`file status: ${fileStatus}`);

  await t.fill('caption', CAPTION);
  // position is a <select>; t.fill handles selectOption
  try { await t.fill('position', POSITION); } catch (e) { t.note(`fill position failed: ${e.message}`); }

  const vals = await t.page.evaluate(() => ({
    caption: document.querySelector('[name="caption"]')?.value || '',
    position: document.querySelector('[name="position"]')?.value || '',
  })).catch(() => ({}));
  t.note(`field values: ${JSON.stringify(vals)}`);
  t.assert(vals.caption === CAPTION, `caption field holds custom text (got: ${vals.caption})`);
  t.assert(vals.position === POSITION, `position set to bottom (got: ${vals.position})`);

  // Run the way a customer would
  await t.clickButton('Add Caption');

  // Poll until output reflects OUR caption / download / meta (avoid placeholder false-positive from waitSettled)
  const expectedMetaRe = new RegExp(`Caption.*Sunset over the harbour.*added at the bottom`, 'i');
  let settledKind = 'timeout';
  let metaNow = '';
  for (let i = 0; i < 60; i++) {
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { settledKind = 'error'; t.note(`error: ${errNow}`); break; }
    metaNow = (await t.page.locator('[data-wb-meta]').textContent().catch(() => '')) || '';
    // meta may be inside output too; grab body snippet as fallback
    if (expectedMetaRe.test(metaNow)) { settledKind = 'output'; break; }
    const hasDl = await t.page.evaluate(() => [...document.querySelectorAll('a')].some((a) => /captioned\.png/i.test(a.textContent || '') || (/download/i.test(a.textContent || '') && a.hasAttribute('download')))).catch(() => false);
    const hasImg = await t.page.locator('[data-wb-output] img').count().catch(() => 0);
    // Require meta match specifically before declaring output, to avoid placeholder/default sample output
    if (i > 4 && hasDl && hasImg > 0 && /Sunset/i.test(metaNow)) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settledKind=${settledKind} meta=${metaNow}`);
  if (settledKind === 'error') {
    const err = await t.errorText().catch(() => '');
    t.assert(false, `tool error: ${err}`);
    return;
  }
  t.assert(settledKind === 'output', 'run produced captioned output reflecting custom caption (meta poll)');

  const meta = (await t.page.locator('[data-wb-meta]').textContent().catch(() => '')) || metaNow;
  const outputText = await t.outputText().catch(() => '');
  t.note(`meta: ${meta} | outputText: ${(outputText || '').slice(0, 300)}`);
  t.assert(expectedMetaRe.test(meta) || expectedMetaRe.test(outputText), `meta/output reports caption added at bottom with custom text (meta=${meta})`);
  t.assert(/Sunset over the harbour, Aug 2026/.test(meta) || /Sunset over the harbour/.test(meta), 'meta contains custom caption text');

  // Preview image should exist and be taller than original: 480 x (300 + round(300*0.14)+24 = 366)
  const previewCount = await t.page.locator('[data-wb-output] img').count().catch(() => 0);
  t.assert(previewCount > 0, 'captioned preview image rendered in output');

  // Download verification
  const clicked = await t.clickDownloadLink(/captioned\.png/i).catch(() => false) || await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(600);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured via clickDownloadLink+saveDownloads');
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 1000, `download non-empty >1000 bytes (${d.name} ${d.bytes})`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
    t.assert(/-captioned\.png$/i.test(d.name), `download filename ends -captioned.png (got ${d.name})`);

    try {
      const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'add-caption', d.name);
      const buf = fs.readFileSync(dlPath);
      const dims = pngDims(buf);
      t.note(`download PNG dims: ${JSON.stringify(dims)} bytes=${buf.length}`);
      t.assert(!!dims && dims.w === 480 && dims.h === 366, `download dimensions 480x366 (480x300 + 66px caption bar) got ${dims && dims.w}x${dims && dims.h}`);

      // Semantic pixel check on downloaded file:
      // - bottom bar corner (x=5,y=h-5) and (x=5,y=310) should be caption bar colour #111827 = (17,24,39)
      // - top-left corner should NOT be that dark bar colour (original gradient)
      // - bottom bar should contain many white pixels (the caption text), unlike a solid bar
      const pixelCheck = await t.page.evaluate(async ([b64]) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        const px = (x, y) => { const d = ctx.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]]; };
        // count near-white pixels in bottom bar band y=300..366
        let white = 0;
        const band = ctx.getImageData(0, 300, c.width, 66).data;
        for (let i = 0; i < band.length; i += 4) {
          if (band[i] > 200 && band[i+1] > 200 && band[i+2] > 200) white++;
        }
        // count near-white in top region for comparison
        return {
          w: c.width, h: c.height,
          topLeft: px(5, 5),
          bottomLeft: px(5, c.height - 5),
          bottomMidLeftBar: px(5, 315),
          bottomWhite: white,
        };
      }, [buf.toString('base64')]).catch((e) => ({ error: String(e).slice(0, 300) }));
      t.note(`pixelCheck: ${JSON.stringify(pixelCheck)}`);
      if (pixelCheck && pixelCheck.bottomLeft) {
        t.assert(pixelCheck.w === 480 && pixelCheck.h === 366, `pixelCheck/preview dims 480x366 (got ${pixelCheck.w}x${pixelCheck.h})`);
        const isBar = (p) => p && Math.abs(p[0]-17) <= 3 && Math.abs(p[1]-24) <= 3 && Math.abs(p[2]-39) <= 3;
        t.assert(isBar(pixelCheck.bottomLeft), `bottom-left pixel is caption bar #111827 (got ${JSON.stringify(pixelCheck.bottomLeft)})`);
        t.assert(isBar(pixelCheck.bottomMidLeftBar), `bottom bar left pixel at y=315 is #111827 (got ${JSON.stringify(pixelCheck.bottomMidLeftBar)})`);
        t.assert(!isBar(pixelCheck.topLeft), `top-left pixel is NOT caption bar colour (original image) (got ${JSON.stringify(pixelCheck.topLeft)})`);
        t.assert(pixelCheck.bottomWhite > 100, `bottom bar contains white caption text pixels >100 (got ${pixelCheck.bottomWhite})`);
      } else {
        t.assert(false, `pixel check ran (got ${JSON.stringify(pixelCheck)})`);
      }
    } catch (e) {
      t.assert(false, `download semantic check failed: ${String(e).slice(0, 200)}`);
    }
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);
}
