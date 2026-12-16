import fs from 'node:fs';
import path from 'node:path';

function pngDims(buf) {
  if (!buf || buf.length < 24 || buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

export default async function run(t) {
  const HEIC = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/phone-size.heic';

  // 1) Page loads with right heading/controls
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/convert heic to png/i.test(h), `heading is "Convert HEIC to PNG" (got: ${h})`);
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'HEIC file picker present');
  const btnText = await t.page.locator('button[data-run]').first().textContent().catch(() => '');
  t.assert(/convert heic to png/i.test(btnText || ''), `primary button present (got: ${(btnText || '').trim()})`);
  const hasW = await t.page.locator('input[name="width"]').count();
  const hasH = await t.page.locator('input[name="height"]').count();
  t.assert(hasW > 0 && hasH > 0, `width/height fields present (w=${hasW} h=${hasH})`);

  // Verify the real fixture exists and is a real HEIC (ftypheic, 4032x3024 per sips)
  const srcBuf = fs.readFileSync(HEIC);
  t.note(`source HEIC bytes=${srcBuf.length} ftyp=${srcBuf.subarray(4, 12).toString()}`);
  t.assert(srcBuf.length > 100000, `real phone-size.heic fixture non-empty (${srcBuf.length} bytes)`);
  t.assert(srcBuf.subarray(4, 8).toString() === 'ftyp' && /heic|heif|mif1/i.test(srcBuf.subarray(8, 12).toString()), 'source is real HEIC (ftyp/heic)');

  // 2) Upload OWN realistic input (real 4032x3024 phone HEIC, not Try sample)
  await t.uploadFirst([HEIC]);
  await t.page.waitForTimeout(1500);
  const bodyAfterUpload = await t.page.evaluate(() => document.body.innerText.slice(0, 4000)).catch(() => '');
  t.note(`after upload mentions phone-size.heic: ${/phone-size\.heic/i.test(bodyAfterUpload)}`);
  t.assert(/phone-size\.heic/i.test(bodyAfterUpload), 'uploaded phone-size.heic shown on page');

  // Custom action: resize to a portal-friendly 800x600 (keeps 4:3 ratio of 4032x3024)
  await t.fill('width', '800');
  await t.fill('height', '600');
  const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
  t.assert(wVal === '800' && hVal === '600', `custom size entered (width=${wVal}, height=${hVal})`);

  // 3) Run like a customer
  await t.clickButton(/convert heic to png/i);

  // Poll (not just waitSettled, which can false-positive on placeholder output)
  // until an error appears or a blob/download link reflecting our run is present.
  let settledKind = 'timeout';
  let errText = '';
  for (let i = 0; i < 90; i++) {
    errText = await t.errorText();
    if (errText) { settledKind = 'error'; break; }
    const hasDl = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') && ((a.hasAttribute('download')) || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    if (hasDl) { settledKind = 'output'; break; }
    if (t.downloads.length) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(1000);
  }
  const out = await t.page.evaluate(() => document.body.innerText.slice(0, 4000)).catch(() => '');
  t.note(`settled=${settledKind} err=${errText} bodySnippet=${out.slice(0, 500).replace(/\s+/g, ' ')}`);
  if (settledKind === 'error') {
    t.assert(false, `tool error: ${errText}`);
    return;
  }
  t.assert(settledKind === 'output', 'heic-to-png produced download link/output after Convert click');

  // 4) Download and verify semantically
  let clicked = false;
  for (let i = 0; i < 30 && !clicked; i++) {
    clicked = await t.clickDownloadLink();
    if (!clicked) await t.page.waitForTimeout(1000);
  }
  t.assert(clicked, 'download link clicked');
  for (let i = 0; i < 30 && t.downloads.length === 0; i++) await t.page.waitForTimeout(500);
  t.assert(t.downloads.length > 0, `download captured (${t.downloads.length})`);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  const pngDls = dl.filter((d) => /\.png$/i.test(d.name || '') && d.bytes > 0);
  t.assert(pngDls.length > 0, 'PNG download captured via clickDownloadLink+saveDownloads');
  if (pngDls.length) {
    const d = pngDls[pngDls.length - 1];
    t.assert(d.bytes > 1000, `PNG non-empty (${d.bytes} bytes, name=${d.name})`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'heic-to-png', d.name);
    const buf = fs.readFileSync(dlPath);
    const dims = pngDims(buf);
    t.note(`PNG dims: ${JSON.stringify(dims)}`);
    t.assert(!!dims, 'PNG IHDR dimensions parseable');
    if (dims) t.assert(dims.w === 800 && dims.h === 600, `output PNG is custom 800x600 (got ${dims.w}x${dims.h})`);
  }
}
