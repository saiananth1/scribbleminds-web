import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  const RGB = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/rgb.jpg'; // 48x24 JPEG

  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/JPG.*PNG/i.test(heading), `heading mentions JPG to PNG: "${heading.trim()}"`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  // Primary customer use case: upload a real JPG (48x24) -- not the Try-sample alone.
  await t.uploadFirst([RGB]);

  // Poll until Convert button is enabled (upload accepted) rather than fixed sleep.
  let convertEnabled = false;
  for (let i = 0; i < 40; i++) {
    const btn = t.page.getByRole('button', { name: /Convert JPG to PNG/i }).first();
    if ((await btn.count()) > 0 && (await btn.isEnabled().catch(() => false))) { convertEnabled = true; break; }
    await t.page.waitForTimeout(300);
  }
  t.assert(convertEnabled, 'Convert JPG to PNG button enabled after uploading rgb.jpg');

  const errAfterUpload = await t.errorText();
  t.assert(!errAfterUpload, `no error after upload (error="${errAfterUpload}")`);

  // Custom action: resize to width 24 (aspect kept -> expect 24x12 PNG).
  const widthLoc = t.page.getByLabel('Width (px)');
  const widthVisible = (await widthLoc.count()) > 0 && (await widthLoc.first().isVisible().catch(() => false));
  t.assert(widthVisible, 'Width (px) field visible after upload');
  if (widthVisible) {
    await widthLoc.first().fill('24');
    const wv = await widthLoc.first().inputValue();
    t.assert(wv === '24', `Width field set to custom 24 (got "${wv}")`);
  }

  await t.clickButton(/Convert JPG to PNG/i);

  // Poll until output reflects OUR custom resize (rgb.png at 24 x 12), not a placeholder/default.
  let output = '';
  let downloadVisible = false;
  for (let i = 0; i < 60; i++) {
    await t.page.waitForTimeout(500);
    output = await t.page.evaluate(() => document.body.innerText).catch(() => '');
    const link = t.page.getByRole('link', { name: /Download/i }).first();
    downloadVisible = (await link.count()) > 0 && (await link.isVisible().catch(() => false));
    if (downloadVisible && /rgb\.png/i.test(output) && /24\s*[×x]\s*12/.test(output)) break;
    const err = await t.errorText();
    if (err) { t.note(`poll error: ${err}`); break; }
  }
  t.note(`output-snippet: ${output.replace(/\s+/g, ' ').slice(0, 400)}`);
  t.assert(downloadVisible, 'download link visible after conversion');
  t.assert(/rgb\.png/i.test(output), 'result names rgb.png (derived from our rgb.jpg)');
  t.assert(/24\s*[×x]\s*12/.test(output), 'result shows custom-resized dimensions 24 × 12 (from 48×24 with Width=24)');
  const errFinal = await t.errorText();
  t.assert(!errFinal, `no tool error after conversion (error="${errFinal}")`);

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'clicked Download link');
  await t.page.waitForTimeout(800);

  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured via harness (${saved.length} file(s))`);
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 0, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
    t.assert(/\.png$/i.test(d.name), `download filename ends .png (got ${d.name})`);
  }

  // Semantic verification of downloaded PNG: parse IHDR width/height.
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'jpg-to-png', 'rgb.png');
  let ihdrOk = false;
  let dims = '';
  try {
    const buf = fs.readFileSync(dlPath);
    const isPng = buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const w = isPng ? buf.readUInt32BE(16) : 0;
    const h = isPng ? buf.readUInt32BE(20) : 0;
    dims = `${w}x${h}`;
    ihdrOk = isPng && w === 24 && h === 12;
    t.note(`PNG IHDR: ${dims} bytes=${buf.length}`);
  } catch (e) {
    t.note(`IHDR read failed: ${String(e).slice(0, 200)}`);
  }
  t.assert(ihdrOk, `downloaded PNG IHDR is custom 24x12 (got ${dims})`);
}
