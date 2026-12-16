import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.assert(/PSD\s+to\s+GIF/i.test(heading), `heading is PSD to GIF: ${heading.trim()}`);
  t.note(`heading: ${heading.trim()}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.assert(/psd/i.test(accept || ''), `file input accepts PSD: ${accept}`);
  t.note(`accept=${accept}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Convert PSD to GIF/i.test(bodyText), 'page shows Convert PSD to GIF controls/copy');
  // Width/Height inputs are present in DOM even if labels render after staging
  const widthInputCount = await t.page.locator('input[name="width"]').count();
  const heightInputCount = await t.page.locator('input[name="height"]').count();
  t.assert(widthInputCount > 0 && heightInputCount > 0, `width/height inputs present (w=${widthInputCount}, h=${heightInputCount})`);

  // Real PSD fixture from repo image-tools fixtures: 48x24 RGBA per `file` (908 bytes, 8BPS)
  const psdPath = path.join(process.cwd(), 'tests', 'fixtures', 'image-tools', 'layers.psd');
  t.assert(fs.existsSync(psdPath), `real PSD fixture exists: ${psdPath}`);
  if (fs.existsSync(psdPath)) {
    const psd = fs.readFileSync(psdPath);
    const magic = psd.subarray(0, 4).toString('latin1');
    t.assert(magic === '8BPS', `custom PSD has 8BPS magic (${magic}, bytes=${psd.length})`);
    // PSD header: height at offset 14 (BE u32), width at 18
    const h = psd.readUInt32BE(14), w = psd.readUInt32BE(18);
    t.assert(w === 48 && h === 24, `PSD header dimensions 48x24 (got ${w}x${h})`);
    t.note(`psd bytes=${psd.length} dims=${w}x${h}`);
  }

  await t.uploadFirst([psdPath]);
  await t.page.waitForTimeout(1000);
  const uploadedName = await t.page.evaluate(() => {
    const el = document.querySelector('input[type="file"]');
    return el && el.files && el.files[0] ? el.files[0].name : '';
  }).catch(() => '');
  const bodyHasName = await t.page.evaluate((n) => (document.body.innerText || '').includes(n), 'layers.psd').catch(() => false);
  t.assert(uploadedName === 'layers.psd' || bodyHasName, `upload reflected custom PSD (input=${uploadedName}, bodyHasName=${bodyHasName})`);

  const bodyAfterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Width \(px\)/i.test(bodyAfterUpload), 'Width field label present after upload');
  t.assert(/Height \(px\)/i.test(bodyAfterUpload), 'Height field label present after upload');

  // Custom customer action: resize to fit inside 24x12 (half of 48x24, same aspect)
  await t.fill('width', '24');
  await t.fill('height', '12');
  const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
  t.assert(wVal === '24' && hVal === '12', `width/height fields set to 24x12 (${wVal}x${hVal})`);

  const convertCount = await t.page.getByRole('button', { name: /Convert PSD to GIF/i }).count();
  t.assert(convertCount > 0, `Convert PSD to GIF button present after upload (count=${convertCount})`);
  if (convertCount > 0) {
    const disabled = await t.page.getByRole('button', { name: /Convert PSD to GIF/i }).first().isDisabled().catch(() => null);
    t.note(`convert disabled=${disabled}`);
    t.assert(disabled === false, `Convert button enabled after upload (disabled=${disabled})`);
  }

  await t.clickButton(/Convert PSD to GIF/i);
  t.note('clicked Convert PSD to GIF');

  let settledKind = 'timeout';
  let lastError = '';
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    lastError = await t.errorText().catch(() => '');
    if (lastError) { settledKind = 'error'; break; }
    const hasDl = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    if (hasDl) { settledKind = 'output'; break; }
    // also ready text
    const ready = await t.page.evaluate(() => /Your image is ready to download/i.test(document.body.innerText || '')).catch(() => false);
    if (ready) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled=${settledKind} error=${lastError}`);
  t.assert(!lastError, `no tool error${lastError ? ': ' + lastError : ''}`);
  t.assert(settledKind === 'output', `download link / ready output appeared (settled=${settledKind})`);

  const outText = await t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    return out ? (out.textContent || '').trim() : (document.body.innerText || '').slice(0, 1000);
  }).catch(() => '');
  t.note(`output-snippet: ${String(outText).slice(0, 400).replace(/\s+/g, ' ')}`);

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'clicked Download link');
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured via saveDownloads (count=${saved.length})`);
  t.assert(saved.length > 0 && saved.every((d) => d.bytes > 0), `download(s) non-empty ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0 && saved.some((d) => d.magic === 'gif'), `download magic is gif ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0 && /\.gif$/i.test(saved[0].name), `download filename ends .gif: ${saved[0] && saved[0].name}`);

  if (saved.length > 0) {
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'psd-to-gif', saved[0].name);
    t.assert(fs.existsSync(dest), `saved GIF exists on disk: ${dest}`);
    if (fs.existsSync(dest)) {
      const gif = fs.readFileSync(dest);
      const header = gif.subarray(0, 6).toString();
      t.assert(header.startsWith('GIF8'), `GIF header GIF8 (${header}, bytes=${gif.length})`);
      const gw = gif.readUInt16LE(6), gh = gif.readUInt16LE(8);
      t.assert(gw === 24 && gh === 12, `resized GIF dimensions are 24x12 (got ${gw}x${gh})`);
      t.note(`gif header=${header} dims=${gw}x${gh} bytes=${gif.length} file=${saved[0].name}`);
    }
  }
}
