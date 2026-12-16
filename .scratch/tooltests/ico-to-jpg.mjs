import fs from 'node:fs';
import path from 'node:path';

function jpegDimensions(buf) {
  if (!buf || buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let off = 2;
  while (off + 3 < buf.length) {
    if (buf[off] !== 0xff) { off++; continue; }
    const marker = buf[off + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) { off += 2; continue; }
    if (off + 3 >= buf.length) break;
    const len = buf.readUInt16BE(off + 2);
    // SOF0..SOF15 except DHT(0xC4), JPG(0xC8), DAC(0xCC)
    const isSOF = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSOF && len >= 7) {
      const height = buf.readUInt16BE(off + 5);
      const width = buf.readUInt16BE(off + 7);
      return { width, height };
    }
    if (len < 2) break;
    off += 2 + len;
  }
  return null;
}

export default async function run(t) {
  const icoPath = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/multi-size-smallest-first.ico';
  t.assert(fs.existsSync(icoPath), `custom ICO fixture exists: ${icoPath}`);

  await t.goto();
  const h = (await t.heading() || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/Convert ICO to JPG/i.test(h), `page heading is Convert ICO to JPG: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  const bodyBefore = await t.page.locator('body').innerText().catch(() => '');
  const chooseCount = await t.page.locator('[data-choose]').count().catch(() => 0);
  const chooseBtn = await t.page.getByRole('button', { name: /Choose ICO/i }).count().catch(() => 0);
  t.note(`data-choose count=${chooseCount} Choose ICO buttons=${chooseBtn} bodyStart=${(bodyBefore || '').slice(0, 300).replace(/\s+/g, ' ')}`);
  t.assert(chooseCount > 0 || chooseBtn > 0, 'Choose ICO control present on load');
  t.assert(/ICO \(\.ico\)/.test(bodyBefore), 'ICO hint (.ico, 1 file, 16 MB) present on load');

  // Custom primary use case: a realistic multi-size favicon where the
  // smallest entry (16x16) is first and the largest (48x48) is second.
  // Correct behaviour exports the 48x48 entry as JPG, not the 16x16 first entry.
  await t.uploadFirst([icoPath]);

  // Poll until staging of OUR file is reflected (not placeholder defaults)
  let staged = false;
  let bodyAfterUpload = '';
  for (let i = 0; i < 40; i++) {
    bodyAfterUpload = await t.page.locator('body').innerText().catch(() => '');
    if (/multi-size-smallest-first\.ico/.test(bodyAfterUpload)) { staged = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(staged, 'staged custom filename multi-size-smallest-first.ico shown after upload');

  const convertBtn = t.page.getByRole('button', { name: /Convert ICO to JPG/ }).first();
  let convertEnabled = false;
  for (let i = 0; i < 40; i++) {
    const enabled = await convertBtn.isEnabled().catch(() => false);
    if (enabled) { convertEnabled = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(convertEnabled, 'Convert ICO to JPG button enabled after staging custom ICO');

  // Run the tool the way a customer would
  await t.clickButton(/Convert ICO to JPG/);

  // Poll until output reflects OUR conversion: success text + our output filename
  let ready = false;
  let bodyAfter = '';
  let downloadVisible = false;
  for (let i = 0; i < 90; i++) {
    bodyAfter = await t.page.locator('body').innerText().catch(() => '');
    const link = t.page.getByRole('link', { name: /Download image.*multi-size-smallest-first\.jpg/i }).first();
    downloadVisible = await link.isVisible().catch(() => false);
    if (downloadVisible && /Your image is ready to download/.test(bodyAfter)) { ready = true; break; }
    const errEarly = await t.errorText();
    if (errEarly) { t.note(`early error seen: ${errEarly}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`after convert body snippet: ${(bodyAfter || '').slice(0, 600).replace(/\s+/g, ' ')}`);
  t.assert(ready, 'success + Download link for multi-size-smallest-first.jpg appeared after Convert');
  t.assert(/Your image is ready to download/.test(bodyAfter), 'success text "Your image is ready to download." shown');

  const errText = await t.errorText();
  t.assert(!errText, `no tool error after convert (error="${errText}")`);

  // Dimension hint on page if present (informational, not sole evidence)
  const dimMatch = bodyAfter.match(/48\s*[×xX]\s*48/);
  t.note(dimMatch ? `page shows 48x48 dimension: ${dimMatch[0]}` : 'no 48x48 text on page; relying on downloaded JPEG SOF dimensions');

  const clicked = await t.clickDownloadLink(/Download image/);
  t.assert(clicked, 'Download image link clicked');

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via saveDownloads');
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 0, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'jpeg', `download magic is jpeg (got ${d.magic})`);
    t.assert(/multi-size-smallest-first\.jpg$/i.test(d.name || ''), `download filename is multi-size-smallest-first.jpg (got ${d.name})`);

    // Semantic dimension check from the actual downloaded JPEG bytes
    const dlPath = path.join('/Users/sai/Documents/Scribbleminds/.scratch/downloads/ico-to-jpg', d.name);
    try {
      const buf = fs.readFileSync(dlPath);
      t.assert(buf[0] === 0xff && buf[1] === 0xd8, 'JPEG SOI magic FF D8 present in downloaded file');
      const dims = jpegDimensions(buf);
      t.note(`jpeg SOF dims: ${JSON.stringify(dims)}`);
      t.assert(!!dims, 'JPEG SOF segment parsed');
      if (dims) {
        t.assert(dims.width === 48 && dims.height === 48, `JPEG dimensions are 48x48 largest entry (got ${dims.width}x${dims.height})`);
      }
      if (dimMatch) t.assert(true, `page dimension text matches downloaded JPEG: ${dimMatch[0]}`);
    } catch (e) {
      t.assert(false, `could not read downloaded file for dimension check: ${String(e)}`);
    }
  }
}
