import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.assert(/Image Transform/i.test(heading), `heading is Image Transform (got: ${heading.trim() || 'empty'})`);

  const hasFile = await t.page.locator('input[type="file"]').count();
  t.assert(hasFile > 0, 'file input present');

  const hasDegrees = await t.page.locator('input[name="degrees"]').count();
  const hasFlip = await t.page.locator('select[name="flip"]').count();
  const hasCrop = await t.page.locator('select[name="cropRatio"]').count();
  t.assert(hasDegrees > 0, 'degrees control present');
  t.assert(hasFlip > 0, 'flip select present');
  t.assert(hasCrop > 0, 'cropRatio select present');

  // Custom realistic input: upload our own fixture (photo.jpg 320x200), not only Try sample
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(800);
  const bodyAfterUpload = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/photo\.jpg/i.test(bodyAfterUpload), 'uploaded photo.jpg shown in selection');

  // Distinctive custom settings (different from defaults 90deg/none/none/0):
  // 270deg rotate, horizontal flip, 1:1 crop, 12px frame.
  // photo.jpg 320x200 -> rotated 200x320 -> 1:1 crop 200x200 -> +24 frame = 224x224 PNG.
  await t.fill('degrees', '270');
  await t.fill('flip', 'horizontal');
  await t.fill('cropRatio', '1:1');
  await t.fill('frame', '12');

  const degVal = await t.page.locator('input[name="degrees"]').inputValue().catch(() => '');
  const flipVal = await t.page.locator('select[name="flip"]').inputValue().catch(() => '');
  const cropVal = await t.page.locator('select[name="cropRatio"]').inputValue().catch(() => '');
  const frameVal = await t.page.locator('input[name="frame"]').inputValue().catch(() => '');
  t.assert(degVal === '270', `degrees set to 270 (got ${degVal})`);
  t.assert(flipVal === 'horizontal', `flip set to horizontal (got ${flipVal})`);
  t.assert(cropVal === '1:1', `cropRatio set to 1:1 (got ${cropVal})`);
  t.assert(frameVal === '12', `frame set to 12 (got ${frameVal})`);

  // Run the way a customer would: primary action button
  await t.clickButton(/Image Transform/);

  // Poll until output reflects OUR custom input (avoid placeholder false-positive from waitSettled)
  // NOTE: meta text lives in [data-wb-meta] (sibling of [data-wb-output]), so read it directly.
  let output = '';
  let previewDims = null;
  let hasDownloadLink = false;
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    const err = await t.errorText();
    if (err) {
      t.note(`tool error during run: ${err}`);
      break;
    }
    output = await t.page.evaluate(() => {
      const m = document.querySelector('[data-wb-meta]');
      return m ? (m.textContent || '').trim() : '';
    }).catch(() => '');
    previewDims = await t.page.evaluate(() => {
      const imgs = [...document.querySelectorAll('[data-wb-output] img, .results img, img.result-image')];
      // Prefer an img whose src is blob: (the result preview)
      const blob = imgs.find((i) => (i.getAttribute('src') || '').startsWith('blob:')) || imgs[0];
      if (!blob) return null;
      return { w: blob.naturalWidth, h: blob.naturalHeight, src: (blob.getAttribute('src') || '').slice(0, 30) };
    }).catch(() => null);
    hasDownloadLink = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    const reflectsCustom = /270/.test(output) && /horizontal/i.test(output) && /1:1/.test(output) && /12px frame/.test(output);
    if (reflectsCustom && hasDownloadLink && previewDims && previewDims.w === 224 && previewDims.h === 224) break;
    if (reflectsCustom && previewDims && previewDims.w === 224) break;
    await t.page.waitForTimeout(600);
  }
  t.note(`outputText: ${output}`);
  t.note(`previewDims: ${JSON.stringify(previewDims)} hasDownloadLink=${hasDownloadLink}`);

  const errFinal = await t.errorText();
  t.assert(!errFinal, `no tool error (got: ${errFinal || 'none'})`);
  t.assert(/270/.test(output), 'output meta mentions 270 degrees');
  t.assert(/horizontal/i.test(output), 'output meta mentions horizontal flip');
  t.assert(/1:1/.test(output), 'output meta mentions 1:1 crop');
  t.assert(/12px frame/i.test(output), 'output meta mentions 12px frame');
  t.assert(hasDownloadLink, 'download link present after transform');
  t.assert(!!previewDims && previewDims.w === 224 && previewDims.h === 224, `preview is 224x224 (got ${JSON.stringify(previewDims)})`);

  // Download and verify magic + IHDR dimensions semantically
  await t.clickDownloadLink();
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured');
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 0, `download non-empty (${d.bytes} bytes, ${d.name})`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
    t.assert(/transformed\.png$/i.test(d.name), `download filename is *-transformed.png (got ${d.name})`);
    // Parse IHDR directly from saved file for independent semantic proof
    try {
      const dest = path.join(t.fixtures ? path.dirname(t.fixtures) : '.scratch', 'downloads', 'image-transform', d.name);
      // fixtures is .scratch/fixtures; downloads dir is sibling
      const altDest = path.join(process.cwd(), '.scratch', 'downloads', 'image-transform', d.name);
      const filePath = fs.existsSync(altDest) ? altDest : dest;
      const buf = fs.readFileSync(filePath);
      const ihdrW = buf.readUInt32BE(16);
      const ihdrH = buf.readUInt32BE(20);
      t.note(`IHDR ${ihdrW}x${ihdrH} from ${filePath}`);
      t.assert(ihdrW === 224 && ihdrH === 224, `PNG IHDR is 224x224 (got ${ihdrW}x${ihdrH})`);
      t.assert(buf[0] === 0x89 && buf[1] === 0x50, 'PNG signature bytes correct');
    } catch (e) {
      t.note(`IHDR parse failed: ${String(e)}`);
      t.assert(false, `PNG IHDR readable (${String(e).slice(0, 120)})`);
    }
  }
}
