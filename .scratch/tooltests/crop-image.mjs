import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/crop image/i.test(h), `heading is Crop image (got "${h.trim()}")`);

  // File picker present before upload; crop controls appear once an image is loaded
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  // Primary real use case: upload our own 480x300 PNG fixture
  await t.uploadFirst(['sample.png']);

  // Poll until the original-image preview reflects the upload
  const preview = t.page.getByRole('img', { name: 'Preview of the original image' });
  let previewVisible = false;
  for (let i = 0; i < 40 && !previewVisible; i++) {
    previewVisible = await preview.first().isVisible().catch(() => false);
    if (!previewVisible) await t.page.waitForTimeout(500);
  }
  t.assert(previewVisible, 'original image preview visible after uploading sample.png (480x300)');
  for (const label of ['Left edge (%)', 'Top edge (%)', 'Area width (%)', 'Area height (%)']) {
    const loc = t.page.getByLabel(label, { exact: true });
    t.assert((await loc.count()) > 0 && (await loc.first().isVisible().catch(() => false)), `control visible after upload: ${label}`);
  }
  t.assert((await t.page.getByRole('button', { name: 'Crop image', exact: true }).count()) > 0, 'primary "Crop image" button present after upload');
  if (!previewVisible) {
    const err = await t.errorText();
    t.note(`preview not visible; error=${err}`);
    return;
  }

  // Custom crop: left 25%, top 20%, width 50%, height 40% of 480x300 => 240x120 px
  const expectedW = 240, expectedH = 120;
  await t.page.getByLabel('Left edge (%)', { exact: true }).fill('25');
  await t.page.getByLabel('Top edge (%)', { exact: true }).fill('20');
  await t.page.getByLabel('Area width (%)', { exact: true }).fill('50');
  await t.page.getByLabel('Area height (%)', { exact: true }).fill('40');

  const vals = {};
  for (const label of ['Left edge (%)', 'Top edge (%)', 'Area width (%)', 'Area height (%)']) {
    vals[label] = await t.page.getByLabel(label, { exact: true }).inputValue().catch(() => '?');
  }
  t.note(`crop values: ${JSON.stringify(vals)}`);
  t.assert(vals['Left edge (%)'] === '25', `Left edge = 25 (got ${vals['Left edge (%)']})`);
  t.assert(vals['Top edge (%)'] === '20', `Top edge = 20 (got ${vals['Top edge (%)']})`);
  t.assert(vals['Area width (%)'] === '50', `Area width = 50 (got ${vals['Area width (%)']})`);
  t.assert(vals['Area height (%)'] === '40', `Area height = 40 (got ${vals['Area height (%)']})`);

  // Run the tool the way a customer would
  await t.page.getByRole('button', { name: 'Crop image', exact: true }).first().click();

  // Poll for the download link (not just waitSettled, which can false-positive)
  const dlLink = t.page.getByRole('link', { name: /Download image/ }).first();
  let linkVisible = false;
  for (let i = 0; i < 60 && !linkVisible; i++) {
    linkVisible = await dlLink.isVisible().catch(() => false);
    if (linkVisible) break;
    const err = await t.errorText();
    if (err) { t.note(`error while waiting: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  const errText = await t.errorText();
  t.assert(!errText, `no tool error after Crop image (error="${errText}")`);
  t.assert(linkVisible, 'download link visible after cropping');
  if (!linkVisible) return;

  const linkName = (await dlLink.textContent().catch(() => '')) || '';
  t.note(`download link: ${linkName.trim()}`);
  const outText = await t.outputText().catch(() => '');
  t.note(`output text: ${outText.slice(0, 300)}`);

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'clicked download link');
  await t.page.waitForTimeout(800);

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (count=${saved.length})`);
  if (!saved.length) return;
  const d = saved[0];
  t.assert(d.bytes > 0, `download non-empty (${d.bytes} bytes)`);
  t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
  t.assert(/crop/i.test(d.name), `download filename indicates crop (got ${d.name})`);

  // Semantic verification: PNG IHDR dimensions must be exactly 240x120
  const dest = path.join(process.cwd(), '.scratch', 'downloads', 'crop-image', d.name);
  const buf = fs.readFileSync(dest);
  const isPngSig = buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  t.assert(isPngSig, 'file starts with PNG signature');
  if (isPngSig) {
    const w = buf.readUInt32BE(16);
    const hgt = buf.readUInt32BE(20);
    t.note(`PNG dimensions: ${w}x${hgt}, bytes=${buf.length}, name=${d.name}`);
    t.assert(w === expectedW, `cropped width = ${expectedW}px (50% of 480) (got ${w})`);
    t.assert(hgt === expectedH, `cropped height = ${expectedH}px (40% of 300) (got ${hgt})`);
  }
}
