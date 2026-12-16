import fs from 'node:fs';
import path from 'node:path';

function pngDims(buf) {
  if (!buf || buf.length < 24 || buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}
function avifBrands(buf) {
  if (!buf || buf.length < 16 || buf.subarray(4, 8).toString() !== 'ftyp') return null;
  const boxSize = buf.readUInt32BE(0);
  const brands = [];
  for (let o = 8; o + 4 <= Math.min(boxSize, buf.length); o += 4) brands.push(buf.subarray(o, o + 4).toString());
  return brands;
}

export default async function run(t) {
  // 1) Target page loads with right heading/controls
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`target heading: ${h}`);
  t.assert(/convert avif to png/i.test(h), `heading is "Convert AVIF to PNG" (got: ${h})`);
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'AVIF file picker present');
  const btnText = await t.page.locator('button[data-run]').first().textContent().catch(() => '');
  t.assert(/convert avif to png/i.test(btnText || ''), `primary "Convert AVIF to PNG" button present (got: ${(btnText || '').trim()})`);
  const hasW = await t.page.locator('input[name="width"]').count();
  const hasH = await t.page.locator('input[name="height"]').count();
  t.assert(hasW > 0 && hasH > 0, `width/height fields present (w=${hasW} h=${hasH})`);

  // 2) Generate a REAL AVIF input (no AVIF fixture exists) via png-to-avif converter page
  await t.page.goto('http://127.0.0.1:4361/image-tools/png-to-avif/', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await t.page.waitForTimeout(800);
  const h2 = (((await t.heading()) || '')).trim();
  t.note(`png-to-avif heading: ${h2}`);
  t.assert(/convert png to avif/i.test(h2), `generator heading is "Convert PNG to AVIF" (got: ${h2})`);

  // Upload OWN realistic input: the 480x300 sample.png fixture (not Try sample)
  await t.uploadFirst(['sample.png']);
  await t.page.waitForTimeout(800);
  await t.clickButton(/convert png to avif/i);
  const settled1 = await t.waitSettled(60000);
  t.note(`generator settled: ${settled1.kind} output=${(settled1.output || '').slice(0, 300)}`);
  if (settled1.kind === 'error') {
    t.blocked(`png-to-avif generator failed (browser/codec missing?): ${settled1.error}`);
    t.assert(false, `generator error: ${settled1.error}`);
    return;
  }
  t.assert(settled1.kind === 'output', 'png-to-avif produced output/download');

  // Wait for a download link reflecting OUR input, then click it
  let clicked1 = false;
  for (let i = 0; i < 30 && !clicked1; i++) {
    clicked1 = await t.clickDownloadLink();
    if (!clicked1) await t.page.waitForTimeout(1000);
  }
  t.assert(clicked1, 'generator download link clicked');
  // Poll until a download event is registered
  for (let i = 0; i < 30 && t.downloads.length === 0; i++) await t.page.waitForTimeout(500);
  t.assert(t.downloads.length > 0, `generator download captured (${t.downloads.length})`);
  if (!t.downloads.length) return;

  const avifFixture = path.join(process.cwd(), '.scratch', 'fixtures', 'custom-avif-qa.avif');
  const genName = t.downloads[0].suggestedFilename();
  t.note(`generated AVIF filename: ${genName}`);
  await t.downloads[0].saveAs(avifFixture);
  const avifBuf = fs.readFileSync(avifFixture);
  const brands = avifBrands(avifBuf);
  t.note(`generated AVIF bytes=${avifBuf.length} brands=${JSON.stringify(brands)}`);
  t.assert(avifBuf.length > 500, `generated AVIF non-empty (${avifBuf.length} bytes)`);
  t.assert(!!brands && brands.some((b) => ['avif', 'mif1', 'msf1'].includes(b)), `generated file is real AVIF (ftyp brands: ${JSON.stringify(brands)})`);
  t.assert(/\.avif$/i.test(genName), `generated filename ends .avif (got ${genName})`);

  // 3) Back to target: upload OUR generated AVIF, custom resize 240x150, run like a customer
  await t.goto();
  const h3 = (((await t.heading()) || '')).trim();
  t.assert(/convert avif to png/i.test(h3), `back on avif-to-png heading (got: ${h3})`);
  await t.uploadFirst([avifFixture]);
  await t.page.waitForTimeout(1000);
  const bodyAfterUpload = await t.page.evaluate(() => document.body.innerText.slice(0, 3000)).catch(() => '');
  t.note(`after upload mentions custom-avif-qa.avif: ${/custom-avif-qa\.avif/i.test(bodyAfterUpload)}`);

  await t.fill('width', '240');
  await t.fill('height', '150');
  const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
  const hgtVal = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
  t.assert(wVal === '240' && hgtVal === '150', `custom resize entered (width=${wVal}, height=${hgtVal})`);

  await t.clickButton(/convert avif to png/i);
  const settled = await t.waitSettled(60000);
  t.note(`settled: ${settled.kind} output=${(settled.output || '').slice(0, 300)}`);
  if (settled.kind === 'error') {
    t.assert(false, `tool error: ${settled.error}`);
    return;
  }
  t.assert(settled.kind === 'output', 'avif-to-png produced output/download');

  // Poll for download link (waitSettled can false-positive on placeholder output)
  const downloadsBefore = t.downloads.length;
  let clicked = false;
  for (let i = 0; i < 40 && !clicked; i++) {
    clicked = await t.clickDownloadLink();
    if (!clicked) await t.page.waitForTimeout(1000);
  }
  t.assert(clicked, 'download link clicked');
  for (let i = 0; i < 30 && t.downloads.length <= downloadsBefore; i++) await t.page.waitForTimeout(500);
  t.assert(t.downloads.length > downloadsBefore, `PNG download captured (${t.downloads.length} total downloads)`);

  const dl = await t.saveDownloads();
  t.note(`all downloads: ${JSON.stringify(dl)}`);
  const pngDls = dl.filter((d) => /\.png$/i.test(d.name || '') && d.bytes > 0);
  t.assert(pngDls.length > 0, 'PNG download captured via clickDownloadLink+saveDownloads');
  if (pngDls.length) {
    const d = pngDls[pngDls.length - 1];
    t.assert(d.bytes > 1000, `PNG download non-empty (${d.bytes} bytes, name=${d.name})`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'avif-to-png', d.name);
    const buf = fs.readFileSync(dlPath);
    const dims = pngDims(buf);
    t.note(`PNG dimensions: ${JSON.stringify(dims)}`);
    t.assert(!!dims, 'PNG IHDR dimensions parseable');
    if (dims) t.assert(dims.w === 240 && dims.h === 150, `output PNG resized to custom 240x150 (got ${dims.w}x${dims.h})`);
  }
}
