import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.assert(/HEIC\s+to\s+GIF/i.test(heading), `heading is HEIC to GIF: ${heading.trim()}`);
  t.note(`heading: ${heading.trim()}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.assert(/heic/i.test(accept || ''), `file input accepts HEIC: ${accept}`);
  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  t.assert(hasWidth > 0 && hasHeight > 0, `width/height fields present (w=${hasWidth} h=${hasHeight})`);

  // PRIMARY real use case: a realistic phone HEIC photo (real fixture in repo,
  // renamed for this QA run). Verify it is genuinely HEIC before uploading —
  // do not fake input bytes.
  const srcHeic = path.join(process.cwd(), 'tests', 'fixtures', 'image-tools', 'phone-size.heic');
  t.assert(fs.existsSync(srcHeic), `real HEIC fixture exists: ${srcHeic}`);
  if (!fs.existsSync(srcHeic)) return;
  const heicName = 'custom-heic-to-gif-qa.heic';
  const heicPath = path.join(t.fixtures, heicName);
  fs.copyFileSync(srcHeic, heicPath);
  const heicBuf = fs.readFileSync(heicPath);
  const box = heicBuf.subarray(4, 8).toString('ascii');
  const brand = heicBuf.subarray(8, 12).toString('ascii');
  t.assert(box === 'ftyp' && brand === 'heic', `custom input is real HEIC (ftyp brand=${brand}, bytes=${heicBuf.length})`);
  t.assert(heicBuf.length > 900000, `custom input is a full-size phone photo (${heicBuf.length} bytes)`);
  t.note(`wrote custom HEIC ${heicPath} bytes=${heicBuf.length}`);

  await t.uploadFirst([heicPath]);
  await t.page.waitForTimeout(1200);
  const uploadedName = await t.page.evaluate(() => {
    const el = document.querySelector('input[type="file"]');
    return el && el.files && el.files[0] ? el.files[0].name : '';
  }).catch(() => '');
  const bodyHasName = await t.page.evaluate((n) => (document.body.innerText || '').includes(n), heicName).catch(() => false);
  t.assert(uploadedName === heicName || bodyHasName, `upload reflected custom HEIC (input=${uploadedName}, bodyHasName=${bodyHasName})`);

  // Custom customer action: fit inside 160x120 (4:3, matching the 4032x3024 photo).
  await t.fill('width', '160');
  await t.fill('height', '120');
  const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
  t.assert(wVal === '160' && hVal === '120', `width/height fields set to 160x120 (${wVal}x${hVal})`);
  const convertCount = await t.page.getByRole('button', { name: /Convert HEIC to GIF/i }).count();
  t.assert(convertCount > 0, `Convert HEIC to GIF button present after upload (count=${convertCount})`);

  await t.clickButton(/Convert HEIC to GIF/i);
  t.note('clicked Convert HEIC to GIF');

  // Poll until a real download link / error appears (avoid placeholder false-positive).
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
    await t.page.waitForTimeout(500);
  }
  t.note(`settled=${settledKind} error=${lastError}`);
  t.assert(!lastError, `no tool error${lastError ? ': ' + lastError : ''}`);
  t.assert(settledKind === 'output', `download link appeared (settled=${settledKind})`);
  if (settledKind !== 'output') return;

  const outText = await t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    return out ? (out.textContent || '').trim() : (document.body.innerText || '').slice(0, 800);
  }).catch(() => '');
  t.note(`output-snippet: ${String(outText).slice(0, 300).replace(/\s+/g, ' ')}`);

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'clicked Download link');
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured via saveDownloads (count=${saved.length})`);
  t.assert(saved.length > 0 && saved.every((d) => d.bytes > 0), `download(s) non-empty ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0 && saved.some((d) => d.magic === 'gif'), `download magic is gif ${JSON.stringify(saved)}`);
  const gifDl = [...saved].reverse().find((d) => d.magic === 'gif' || /\.gif$/i.test(d.name || ''));
  t.assert(!!gifDl && /\.gif$/i.test(gifDl.name || ''), `download filename ends .gif: ${gifDl && gifDl.name}`);

  if (gifDl) {
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'heic-to-gif', gifDl.name);
    t.assert(fs.existsSync(dest), `saved GIF exists on disk: ${dest}`);
    if (fs.existsSync(dest)) {
      const gif = fs.readFileSync(dest);
      const header = gif.subarray(0, 6).toString();
      t.assert(header.startsWith('GIF8'), `GIF header GIF8 (${header}, bytes=${gif.length})`);
      const gw = gif.readUInt16LE(6), gh = gif.readUInt16LE(8);
      t.assert(gw === 160 && gh === 120, `resized GIF dimensions are 160x120 (got ${gw}x${gh})`);
      t.note(`gif header=${header} dims=${gw}x${gh} bytes=${gif.length} file=${gifDl.name}`);
    }
  }
}
