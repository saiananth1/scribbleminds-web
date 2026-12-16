import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  // Real customer input: genuine Bayer-mosaic DNG fixture from repo tests
  // tests/fixtures/image-tools/bayer.dng (96x64, 16-bit, DNGVersion tag 50706).
  // Not a renamed PNG/JPG; verified on disk before touching the page.
  const dngPath = path.join(process.cwd(), 'tests', 'fixtures', 'image-tools', 'bayer.dng');
  let srcBytes = 0;
  let srcInfo = '';
  try {
    srcBytes = fs.statSync(dngPath).size;
    const buf = fs.readFileSync(dngPath);
    const le = buf.subarray(0, 2).toString('latin1') === 'II';
    const ifdOff = le ? buf.readUInt32LE(4) : buf.readUInt32BE(4);
    const cnt = le ? buf.readUInt16LE(ifdOff) : buf.readUInt16BE(ifdOff);
    let hasDngVersion = false;
    let width = 0, height = 0;
    for (let i = 0; i < cnt; i++) {
      const e = ifdOff + 2 + i * 12;
      const tag = le ? buf.readUInt16LE(e) : buf.readUInt16BE(e);
      const val = le ? buf.readUInt32LE(e + 8) : buf.readUInt32BE(e + 8);
      if (tag === 50706) hasDngVersion = true;
      if (tag === 256) width = val;
      if (tag === 257) height = val;
    }
    srcInfo = `II=${le} IFDoff=${ifdOff} entries=${cnt} DNGVersion=${hasDngVersion} ${width}x${height}`;
  } catch (e) {
    t.note(`stat dng failed: ${String(e).slice(0, 200)}`);
  }
  t.note(`dng bytes=${srcBytes} ${srcInfo}`);
  t.assert(srcBytes > 10000, `real DNG fixture on disk (${srcBytes} bytes)`);
  t.assert(/DNGVersion=true 96x64/.test(srcInfo), `DNG IFD has DNGVersion tag and 96x64 size (${srcInfo})`);

  // (1) Open page, verify heading/controls like a customer
  await t.goto();
  await t.page.waitForTimeout(1000);
  const heading = (await t.heading()) || '';
  const headingTrim = heading.trim();
  t.note(`heading: ${headingTrim}`);
  t.assert(/convert dng to gif/i.test(headingTrim), `heading is "Convert DNG to GIF" (got: ${headingTrim})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'DNG file picker present');
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`file accept: ${accept}`);
  t.assert(/\.dng|dng/i.test(accept || ''), `file input accepts .dng (${accept})`);

  const trySampleCount = await t.page.getByRole('button', { name: 'Try sample' }).count().catch(() => 0);
  t.note(`Try sample buttons on page: ${trySampleCount} (using own real DNG upload regardless, per scenario)`);

  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  t.assert(hasWidth > 0 && hasHeight > 0, `width/height fields present (w=${hasWidth} h=${hasHeight})`);

  const bodyText0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose DNG|DNG \(.dng\)|Bayer/i.test(bodyText0), 'upload instructions (Choose DNG / .dng / Bayer) visible on page');
  t.assert(/GIF/i.test(bodyText0), 'page mentions GIF output');

  // (2) PRIMARY real use case with OWN input + custom action:
  // upload bayer.dng, custom resize to 48x32 (half of 96x64 source).
  await t.uploadFirst([dngPath]);
  await t.page.waitForTimeout(1200);

  let staged = false;
  for (let i = 0; i < 30; i++) {
    const txt = await t.page.locator('body').innerText().catch(() => '');
    if (/bayer\.dng/i.test(txt)) { staged = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`uploaded bayer.dng staged in UI: ${staged}`);
  t.assert(staged, 'UI shows uploaded bayer.dng filename');

  const convertBtnCount = await t.page.getByRole('button', { name: /convert dng to gif/i }).count().catch(() => 0);
  t.assert(convertBtnCount > 0, `"Convert DNG to GIF" button present (count=${convertBtnCount})`);

  await t.fill('width', '48');
  await t.fill('height', '32');
  const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
  t.assert(wVal === '48' && hVal === '32', `custom resize entered width=48 height=32 (got w=${wVal} h=${hVal})`);

  // (3) Run the tool the way a customer would
  await t.clickButton(/convert dng to gif/i);
  t.note('clicked Convert DNG to GIF');

  // Poll until output reflects MY custom input (bayer.gif / download link), avoiding placeholder false-positive
  let hasDownloadLink = false;
  let lastErr = '';
  let lastBody = '';
  const started = Date.now();
  const TIMEOUT = 120000;
  while (Date.now() - started < TIMEOUT) {
    lastErr = await t.errorText().catch(() => '');
    if (lastErr) break;
    lastBody = await t.page.locator('body').innerText().catch(() => '');
    hasDownloadLink = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') &&
        ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    const hasBayerGif = /bayer\.gif/i.test(lastBody);
    if (hasDownloadLink && hasBayerGif) break;
    if (hasDownloadLink && /your image is ready to download/i.test(lastBody)) break;
    await t.page.waitForTimeout(500);
  }
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  t.note(`poll done after ${elapsed}s hasDownloadLink=${hasDownloadLink} hasBayerGif=${/bayer\.gif/i.test(lastBody)} err="${lastErr}" snippet=${lastBody.slice(0, 600).replace(/\s+/g, ' ')}`);
  t.assert(!lastErr, `no tool error after convert${lastErr ? ': ' + lastErr : ''}`);
  t.assert(hasDownloadLink, 'download result link appeared after conversion');
  t.assert(/your image is ready to download/i.test(lastBody), 'result shows "Your image is ready to download."');
  t.assert(/bayer\.gif/i.test(lastBody), 'result shows bayer.gif output filename');
  if (lastErr || !hasDownloadLink) return;

  // (4) Download and verify semantically
  const clicked = await t.clickDownloadLink(/download image/i).catch(() => false) || await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(1000);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'at least one download captured via clickDownloadLink+saveDownloads');
  if (!dl.length) return;
  const d = [...dl].reverse().find((x) => x.magic === 'gif' || /\.gif$/i.test(x.name || '')) || dl[dl.length - 1];
  t.assert(d.bytes > 0, `download non-empty (${d.name} ${d.bytes} bytes)`);
  t.assert(d.magic === 'gif', `download magic is gif (got ${d.magic}, name=${d.name})`);
  t.assert(/bayer\.gif$/i.test(d.name), `download filename is bayer.gif (got ${d.name})`);

  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'dng-to-gif', d.name);
  let buf = Buffer.alloc(0);
  try { buf = fs.readFileSync(dlPath); } catch (e) { t.note(`read dl failed: ${String(e).slice(0, 200)}`); }
  t.assert(buf.length >= 13 && buf.subarray(0, 6).toString().startsWith('GIF8'), `GIF header GIF87a/GIF89a present (${buf.subarray(0, 6).toString()}, ${buf.length} bytes)`);

  const gw = buf.length >= 10 ? buf.readUInt16LE(6) : 0;
  const gh = buf.length >= 10 ? buf.readUInt16LE(8) : 0;
  t.note(`gif logical screen dims: ${gw}x${gh} bytes=${buf.length} header=${buf.subarray(0, 6).toString()}`);
  t.assert(gw === 48 && gh === 32, `GIF dimensions are custom 48x32 (got ${gw}x${gh}, source was 96x64)`);

  // Semantic pixel check: decode in-browser, prove genuinely demosaiced photo not blank/black
  const decoded = await t.page.evaluate(async (b64data) => {
    const bytes = Uint8Array.from(atob(b64data), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: 'image/gif' });
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0);
    const img = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
    const px = (x, y) => { const o = (y * bmp.width + x) * 4; return [img[o], img[o+1], img[o+2], img[o+3]]; };
    let rMin = 255, rMax = 0, nonGrey = 0, nonBlack = 0, n = 0;
    const seen = new Set();
    for (let i = 0; i < img.length; i += 4) {
      const r = img[i], g = img[i+1], b = img[i+2];
      if (r < rMin) rMin = r;
      if (r > rMax) rMax = r;
      n++;
      if (!(r === g && g === b)) nonGrey++;
      if (!(r === 0 && g === 0 && b === 0)) nonBlack++;
      if (i % 16 === 0) seen.add(`${r >> 4},${g >> 4},${b >> 4}`);
    }
    return { w: bmp.width, h: bmp.height, at46: px(4, 6), at00: px(0, 0), rMin, rMax, nonGreyFrac: n ? nonGrey / n : 0, nonBlack, total: n, distinctBuckets: seen.size };
  }, buf.toString('base64')).catch((e) => ({ error: String(e).slice(0, 300) }));
  t.note(`decoded GIF: ${JSON.stringify(decoded)}`);
  t.assert(decoded && decoded.w === 48 && decoded.h === 32, `browser decodes GIF as 48x32 (got ${decoded && decoded.w}x${decoded && decoded.h})`);
  if (decoded && decoded.distinctBuckets !== undefined) {
    t.assert(decoded.distinctBuckets > 3, `decoded GIF is non-uniform demosaiced photo, many colour buckets (got ${decoded.distinctBuckets})`);
    t.assert(decoded.nonBlack > decoded.total * 0.5, `most pixels are not black (got ${decoded.nonBlack}/${decoded.total})`);
    t.assert(decoded.rMax - decoded.rMin > 30, `real tonal range: min=${decoded.rMin} max=${decoded.rMax} (not blank/flat)`);
    // Bayer fixture is red-dominant at (4,6) at half scale in sibling JPG/PNG tests; GIF palette should preserve dominance.
    if (decoded.at46) {
      const [r, g, b] = decoded.at46;
      t.note(`pixel at (4,6): rgb=${decoded.at46.join(',')}`);
      t.assert(r > g + 20 && r > b + 20, `red-dominant pixel at (4,6) from demosaiced Bayer: rgb=${decoded.at46.join(',')} (r>g+20 and r>b+20)`);
    }
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);
}
