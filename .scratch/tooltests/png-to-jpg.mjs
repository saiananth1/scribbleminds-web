import fs from 'node:fs';
import path from 'node:path';

function jpegDimensions(buf) {
  if (!buf || buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let off = 2;
  while (off + 9 < buf.length) {
    if (buf[off] !== 0xff) { off++; continue; }
    const marker = buf[off + 1];
    // SOF0/SOF1/SOF2 (excluding DHT/JPG/DAC markers C4/C8/CC)
    if ((marker === 0xc0 || marker === 0xc1 || marker === 0xc2) && off + 9 < buf.length) {
      const h = buf.readUInt16BE(off + 5);
      const w = buf.readUInt16BE(off + 7);
      return { w, h };
    }
    if (marker === 0xd9 || marker === 0xda) break;
    if (off + 3 >= buf.length) break;
    const len = buf.readUInt16BE(off + 2);
    if (len < 2) break;
    off += 2 + len;
  }
  return null;
}

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(/convert png to jpg/i.test(h), `heading is "Convert PNG to JPG" (got: ${h.trim()})`);

  // Controls present as a customer would see them
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'PNG file picker present');
  // Submit button is disabled/hidden for getByRole until a file is chosen, so check DOM directly pre-upload.
  const convertText = await t.page.locator('button[data-run]').first().textContent().catch(() => '');
  t.assert(/convert png to jpg/i.test(convertText || ''), `primary "Convert PNG to JPG" button present (got: ${(convertText || '').trim()})`);
  const hasQuality = await t.page.locator('input[name="quality"]').count();
  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  t.assert(hasQuality > 0 && hasWidth > 0 && hasHeight > 0, `size/quality fields present (w=${hasWidth} h=${hasHeight} q=${hasQuality})`);

  // PRIMARY real use case with OWN input: upload the 480x300 sample.png fixture file
  // (not Try sample), then customise resize 240x150 and quality 80.
  await t.uploadFirst(['sample.png']);
  await t.page.waitForTimeout(800);
  const bodyAfterUpload = await t.page.evaluate(() => document.body.innerText.slice(0, 3000)).catch(() => '');
  t.note(`after upload mentions sample.png: ${/sample\.png/i.test(bodyAfterUpload)}`);

  await t.fill('width', '240');
  await t.fill('height', '150');
  await t.fill('quality', '80');
  const qVal = await t.page.locator('input[name="quality"]').inputValue().catch(() => '');
  const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
  t.assert(qVal === '80' && wVal === '240', `custom options entered (width=${wVal}, quality=${qVal})`);

  // Run the tool the way a customer would
  await t.clickButton(/convert png to jpg/i);
  const settled = await t.waitSettled(45000);
  t.note(`settled: ${settled.kind} output=${(settled.output || '').slice(0, 300)}`);
  if (settled.kind === 'error') {
    t.assert(false, `tool error: ${settled.error}`);
    return;
  }
  t.assert(settled.kind === 'output', 'conversion produced output/download');

  const outText = await t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    return out ? (out.textContent || '').trim() : '';
  }).catch(() => '');
  t.note(`outputText: ${outText.slice(0, 300)}`);

  // Download and verify semantically
  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (dl.length) {
    const d = dl[0];
    t.assert(d.bytes > 1000, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'jpeg', `download magic is jpeg (got ${d.magic}, name=${d.name})`);
    t.assert(/\.(jpe?g)$/i.test(d.name || ''), `download filename ends .jpg/.jpeg (got ${d.name})`);

    // Parse JPEG SOF for dimensions — custom 240x150 resize should be honoured
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'png-to-jpg', d.name);
    try {
      const buf = fs.readFileSync(dlPath);
      const dims = jpegDimensions(buf);
      t.note(`jpeg dimensions: ${JSON.stringify(dims)}`);
      t.assert(!!dims, 'JPEG SOF dimensions parseable');
      if (dims) t.assert(dims.w === 240 && dims.h === 150, `output resized to custom 240x150 (got ${dims.w}x${dims.h})`);
    } catch (e) {
      t.note(`dimension check read failed: ${String(e).slice(0, 200)}`);
    }
  }
}
