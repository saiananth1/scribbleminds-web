import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  const heicPath = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/phone-size.heic';
  t.assert(fs.existsSync(heicPath), `real HEIC fixture exists at ${heicPath}`);
  const srcBytes = fs.existsSync(heicPath) ? fs.statSync(heicPath).size : 0;
  t.assert(srcBytes > 100000, `real HEIC fixture is a realistic phone photo (${srcBytes} bytes, 4032x3024)`);

  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading=${h}`);
  t.assert(/HEIC to AVIF/i.test(h), `heading shows HEIC to AVIF: ${h.trim()}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'file input present');
  // Convert button is in DOM but hidden until a file is chosen (workspace appears after upload) — check DOM presence pre-upload, role visibility post-upload below
  const domBtnCount = await t.page.locator('button:has-text("Convert HEIC to AVIF")').count();
  t.assert(domBtnCount > 0, 'Convert HEIC to AVIF button present in DOM (hidden until file chosen)');
  const bodyText = await t.page.evaluate(() => document.body.innerText.slice(0, 3000)).catch(() => '');
  t.assert(/Choose HEIC|HEIC \(.heic/i.test(bodyText), 'HEIC chooser / supported-types text visible');

  // PRIMARY real use case: upload own realistic iPhone HEIC photo (not Try sample)
  await t.uploadFirst(heicPath);
  await t.page.waitForTimeout(1000);
  const afterUpload = await t.page.evaluate(() => document.body.innerText.slice(0, 4000)).catch(() => '');
  t.note(`afterUpload snippet: ${afterUpload.slice(0, 300).replace(/\s+/g, ' ')}`);
  t.assert(/phone-size\.heic/i.test(afterUpload), 'uploaded filename phone-size.heic shown in UI');
  const convertBtn2 = t.page.getByRole('button', { name: /Convert HEIC to AVIF/i });
  let btnVisible2 = false;
  try { await convertBtn2.first().waitFor({ state: 'visible', timeout: 10000 }); btnVisible2 = true; } catch {}
  t.assert(btnVisible2, 'Convert HEIC to AVIF button visible/enabled after upload');

  // Custom action: resize to width 320 (from 4032) and quality 80 — proves output reflects MY input, not defaults/sample
  await t.fill('width', '320');
  await t.fill('quality', '80');
  const widthVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
  const qualityVal = await t.page.locator('input[name="quality"]').first().inputValue().catch(() => '');
  t.assert(widthVal === '320', `custom width field = 320 (got ${widthVal})`);
  t.assert(qualityVal === '80', `custom quality field = 80 (got ${qualityVal})`);

  // Run the tool the way a customer would
  await t.clickButton(/Convert HEIC to AVIF/i);

  // Poll until download link for MY file appears (or error), avoiding waitSettled false positives on placeholder output
  // Accessible name is "Download image phone-size.avif" even though visible textContent is just "Download image"
  let downloadLinkText = '';
  let lastError = '';
  let linkAttrs = '';
  const linkLocator = t.page.getByRole('link', { name: /Download image/i });
  const namedLocator = t.page.getByRole('link', { name: /Download image phone-size\.avif/i });
  for (let i = 0; i < 180; i++) {
    lastError = await t.errorText().catch(() => '');
    if (lastError) break;
    const namedCount = await namedLocator.count().catch(() => 0);
    if (namedCount > 0) {
      const first = namedLocator.first();
      const visible = await first.isVisible().catch(() => false);
      if (visible) {
        downloadLinkText = (await first.textContent().catch(() => '')) || '';
        const href = await first.getAttribute('href').catch(() => '');
        const dlAttr = await first.getAttribute('download').catch(() => '');
        const aria = await first.getAttribute('aria-label').catch(() => '');
        linkAttrs = `text=${downloadLinkText} downloadAttr=${dlAttr} aria=${aria} href=${String(href).slice(0, 40)}`;
        t.note(`poll ${i}: download visible ${linkAttrs}`);
        break;
      }
    }
    // fallback info once generic link appears
    if (i % 20 === 0 && await linkLocator.count().catch(() => 0)) {
      const g = linkLocator.first();
      if (await g.isVisible().catch(() => false)) {
        t.note(`poll ${i} generic download downloadAttr=${await g.getAttribute('download').catch(() => '')} aria=${await g.getAttribute('aria-label').catch(() => '')}`);
      }
    }
    await t.page.waitForTimeout(500);
  }
  t.note(`downloadLinkText=${downloadLinkText} linkAttrs=${linkAttrs} lastError=${lastError}`);
  t.assert(!lastError, `no tool error after conversion (got: ${lastError || 'none'})`);
  t.assert(/Download image/i.test(downloadLinkText) && (/phone-size\.avif/i.test(linkAttrs) || await namedLocator.count().catch(() => 0) > 0), `download link accessible name is for my converted file phone-size.avif: ${linkAttrs}`);

  if (!downloadLinkText) {
    return; // assertions above will FAIL with evidence
  }

  const clicked = await t.clickDownloadLink(/Download image phone-size\.avif/i);
  if (!clicked) await t.clickDownloadLink(/Download/i);
  t.assert(clicked, 'clicked download link');

  // downloads may be captured by harness listener; wait a bit then save
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`savedDownloads=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via harness');
  t.assert(saved.some((d) => d.bytes > 0 && /\.avif$/i.test(d.name)), `download is non-empty .avif: ${JSON.stringify(saved)}`);

  const dlEntry = saved.find((d) => /\.avif$/i.test(d.name)) || saved[0];
  if (dlEntry && dlEntry.name !== 'unknown') {
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'heic-to-avif', dlEntry.name);
    t.assert(fs.existsSync(dlPath), `downloaded file exists at ${dlPath}`);
    if (fs.existsSync(dlPath)) {
      const buf = fs.readFileSync(dlPath);
      const ftyp = buf.subarray(4, 8).toString('ascii');
      const brand = buf.subarray(8, 12).toString('ascii');
      const compat = buf.subarray(0, Math.min(32, buf.length)).toString('ascii');
      t.note(`magic ftyp=${ftyp} brand=${brand} head=${JSON.stringify(compat)} bytes=${buf.length}`);
      t.assert(ftyp === 'ftyp', `AVIF ISO-BMFF ftyp box present (got ${ftyp})`);
      t.assert(brand === 'avif' || compat.includes('avif'), `AVIF brand present (brand=${brand}, head=${compat})`);
      t.assert(buf.length > 500, `AVIF download non-trivial size (${buf.length} bytes)`);

      // Semantic decode: dimensions must reflect custom width=320 on 4032x3024 source => 320x240
      let dims = null;
      try {
        dims = await t.page.evaluate(async (arr) => {
          const blob = new Blob([new Uint8Array(arr)], { type: 'image/avif' });
          const bmp = await createImageBitmap(blob);
          return { width: bmp.width, height: bmp.height };
        }, Array.from(buf));
      } catch (e) {
        t.note(`browser decode failed (${String(e).slice(0, 200)}), trying sharp fallback`);
        try {
          const sharpMod = await import('sharp');
          const sharp = sharpMod.default || sharpMod;
          const meta = await sharp(buf).metadata();
          dims = { width: meta.width, height: meta.height, format: meta.format };
        } catch (e2) {
          t.note(`sharp fallback also failed: ${String(e2).slice(0, 200)}`);
        }
      }
      t.note(`decoded dims=${JSON.stringify(dims)}`);
      t.assert(dims && dims.width === 320, `decoded AVIF width == custom 320 (got ${JSON.stringify(dims)})`);
      t.assert(dims && dims.height === 240, `decoded AVIF height == 240 proportional to 4032x3024 source (got ${JSON.stringify(dims)})`);
    }
  }
}
