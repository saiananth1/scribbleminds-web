import fs from 'node:fs';
import path from 'node:path';

function isTiff(buf) {
  if (!buf || buf.length < 8) return false;
  return (buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00) ||
         (buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a);
}
function parseTiff(buf) {
  if (!isTiff(buf)) return null;
  const le = buf[0] === 0x49;
  const u16 = (o) => le ? buf.readUInt16LE(o) : buf.readUInt16BE(o);
  const u32 = (o) => le ? buf.readUInt32LE(o) : buf.readUInt32BE(o);
  try {
    const ifdOffset = u32(4);
    if (ifdOffset + 2 > buf.length) return null;
    const count = u16(ifdOffset);
    const tags = {};
    for (let i = 0; i < count; i++) {
      const e = ifdOffset + 2 + i * 12;
      if (e + 12 > buf.length) break;
      const tag = u16(e);
      const type = u16(e + 2);
      const cnt = u32(e + 4);
      let val = null;
      // SHORT(3) inline, LONG(4) inline, BYTE(1) inline
      if (cnt >= 1 && cnt <= 2) {
        if (type === 3) val = u16(e + 8);
        else if (type === 4) val = u32(e + 8);
        else if (type === 1) val = buf[e + 8];
      } else if (cnt === 1) {
        if (type === 3) val = u16(e + 8);
        else if (type === 4) val = u32(e + 8);
      }
      if (val !== null) tags[tag] = val;
      else tags[tag] = { type, cnt, raw: buf.subarray(e + 8, e + 12).toString('hex') };
    }
    return {
      width: tags[256], height: tags[257],
      bitsPerSample: tags[258], compression: tags[259],
      photometric: tags[262], samplesPerPixel: tags[277],
      tagCount: count, tags,
    };
  } catch { return null; }
}
function dngInfo(buf) {
  if (!isTiff(buf)) return null;
  const le = buf[0] === 0x49;
  const u16 = (o) => le ? buf.readUInt16LE(o) : buf.readUInt16BE(o);
  const u32 = (o) => le ? buf.readUInt32LE(o) : buf.readUInt32BE(o);
  const ifd = u32(4);
  const count = u16(ifd);
  let w = null, h = null, hasDngVersion = false;
  for (let i = 0; i < count; i++) {
    const e = ifd + 2 + i * 12;
    const tag = u16(e), type = u16(e + 2), cnt = u32(e + 4);
    let v = null;
    if (cnt >= 1) { if (type === 3) v = u16(e + 8); else if (type === 4) v = u32(e + 8); }
    if (tag === 256) w = v; if (tag === 257) h = v; if (tag === 50706) hasDngVersion = true;
  }
  return { w, h, hasDngVersion, count };
}

export default async function run(t) {
  // Real DNG input from repo fixture (no .scratch DNG fixture, do not fake bytes)
  const dngPath = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/bayer.dng';
  let srcInfo = null;
  try {
    const src = fs.readFileSync(dngPath);
    t.assert(src.length > 1000, `real DNG fixture exists (${src.length} bytes)`);
    t.assert(src[0] === 0x49 && src[1] === 0x49 && src[2] === 0x2a && src[3] === 0x00, 'fixture bayer.dng is little-endian TIFF/DNG container');
    srcInfo = dngInfo(src);
    t.note(`fixture info: ${JSON.stringify(srcInfo)}`);
    t.assert(srcInfo && srcInfo.hasDngVersion, 'fixture has DNGVersion tag 50706 (genuine DNG, not renamed TIFF)');
    t.assert(srcInfo && srcInfo.w === 96 && srcInfo.h === 64, `fixture dimensions 96x64 (got ${srcInfo?.w}x${srcInfo?.h})`);
  } catch (e) {
    t.assert(false, `could not read real DNG fixture: ${String(e).slice(0, 200)}`);
    return;
  }

  await t.goto();
  await t.page.waitForTimeout(800);
  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/convert dng to tiff/i.test(heading), `heading is Convert DNG to TIFF (got: ${heading})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'file input present');
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`file accept: ${accept}`);
  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/\.dng/i.test(accept || '') || /\.dng/i.test(body0), `file input accepts .dng (accept=${accept})`);
  t.assert(/choose dng/i.test(body0), 'page shows Choose DNG control');
  t.assert(/dng \(\.dng\)|16 mb/i.test(body0), 'page shows DNG format/limits note (16 MB)');

  const convertCount = await t.page.evaluate(() =>
    [...document.querySelectorAll('button')].filter((b) => /Convert DNG to TIFF/i.test(b.textContent || '')).length
  ).catch(() => 0);
  t.assert(convertCount > 0, `primary "Convert DNG to TIFF" button present (count=${convertCount})`);

  const hasWidth = await t.page.locator('[name="width"]').count();
  const hasHeight = await t.page.locator('[name="height"]').count();
  t.note(`width/height fields: w=${hasWidth} h=${hasHeight}`);
  const trySampleCount = await t.page.getByRole('button', { name: 'Try sample' }).count().catch(() => 0);
  t.note(`Try sample count=${trySampleCount} (primary case uses own upload regardless)`);

  // PRIMARY real use case: upload own bayer.dng (12.7 KB, 96x64 Bayer)
  await t.uploadFirst([dngPath]);
  let staged = false;
  for (let i = 0; i < 30; i++) {
    const txt = await t.page.locator('body').innerText().catch(() => '');
    if (/bayer\.dng/i.test(txt)) { staged = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(staged, 'uploaded bayer.dng appears in staged selection');

  // Custom action distinct from defaults/sample: resize to 48x32
  let usedCustomResize = false;
  if (hasWidth > 0 && hasHeight > 0) {
    await t.fill('width', '48');
    await t.fill('height', '32');
    const vals = await t.page.evaluate(() => ({
      width: document.querySelector('[name="width"]')?.value || '',
      height: document.querySelector('[name="height"]')?.value || '',
    })).catch(() => ({}));
    t.note(`field values after fill: ${JSON.stringify(vals)}`);
    t.assert(vals.width === '48', `width field holds custom 48 (got: ${vals.width})`);
    t.assert(vals.height === '32', `height field holds custom 32 (got: ${vals.height})`);
    usedCustomResize = vals.width === '48' && vals.height === '32';
  } else {
    t.note('no width/height fields; custom action is the real DNG upload itself, expected dims stay 96x64');
  }

  // Run like a customer
  await t.clickButton(/Convert DNG to TIFF/i);

  // Poll until output reflects OUR input (bayer.tiff + ready), avoid waitSettled false-positive on placeholder
  let settled = 'timeout';
  let lastBody = '';
  let lastErr = '';
  for (let i = 0; i < 180; i++) {
    lastErr = await t.errorText().catch(() => '');
    if (lastErr) { settled = 'error'; break; }
    lastBody = await t.page.locator('body').innerText().catch(() => '');
    const hasReady = /your image is ready to download/i.test(lastBody);
    const hasBayerTiff = /bayer\.tiff/i.test(lastBody);
    const hasDl = await t.page.evaluate(() => [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')))).catch(() => false);
    if (hasReady && hasBayerTiff && hasDl) { settled = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled=${settled} err=${lastErr} snippet=${lastBody.slice(0, 700).replace(/\s+/g, ' ')}`);
  if (settled === 'error') { t.assert(false, `tool error: ${lastErr}`); return; }
  t.assert(settled === 'output', 'conversion produced ready/download output reflecting bayer.dng as bayer.tiff');
  t.assert(/your image is ready to download/i.test(lastBody), 'result shows "Your image is ready to download."');
  t.assert(/bayer\.tiff/i.test(lastBody), 'result shows bayer.tiff output filename');

  const clicked = await t.clickDownloadLink(/download image/i).catch(() => false) || await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured via clickDownloadLink+saveDownloads');
  if (!saved.length) return;
  const d = saved.find((x) => /\.(tiff|tif)$/i.test(x.name || '')) || saved[saved.length - 1];
  t.assert(d.bytes > 0, `download non-empty (${d.name} ${d.bytes} bytes)`);
  t.assert(/\.(tiff|tif)$/i.test(d.name || ''), `download filename ends .tiff (got ${d.name})`);
  t.assert(/bayer\.tiff$/i.test(d.name), `download filename is bayer.tiff (got ${d.name})`);
  t.assert(d.bytes > 500, `download is substantive TIFF not empty stub (${d.bytes} bytes)`);

  // Semantic verification: TIFF magic + IFD dims/bits (harness magicOf returns 'data' for TIFF, so parse file directly)
  try {
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', t.slug, d.name);
    const buf = fs.readFileSync(dlPath);
    t.note(`tiff head hex=${buf.subarray(0, 4).toString('hex')} bytes=${buf.length}`);
    t.assert(isTiff(buf), 'download magic is TIFF (II*\\0 or MM\\0*)');
    const info = parseTiff(buf);
    t.note(`tiff IFD: ${JSON.stringify(info && { w: info.width, h: info.height, bps: info.bitsPerSample, comp: info.compression, photo: info.photometric, spp: info.samplesPerPixel, tags: info.tagCount })}`);
    t.assert(!!info, 'TIFF IFD parseable');
    if (info) {
      if (usedCustomResize) {
        t.assert(info.width === 48 && info.height === 32, `output resized to custom 48x32 (got ${info.width}x${info.height}, source 96x64)`);
      } else {
        t.assert(info.width === 96 && info.height === 64, `output preserves source 96x64 (got ${info.width}x${info.height})`);
      }
      // BitsPerSample may be scalar 8 or object if array; accept 8
      const bps = typeof info.bitsPerSample === 'number' ? info.bitsPerSample : null;
      if (bps !== null) t.assert(bps === 8, `BitsPerSample is 8 (got ${bps})`);
      else t.note(`BitsPerSample raw: ${JSON.stringify(info.bitsPerSample)}`);
      // Compression tag present (1=none or 32946/8 deflate) - just note, assert numeric or present
      t.assert(info.compression !== undefined, `Compression tag present (got ${JSON.stringify(info.compression)})`);
    }
    // Try browser decode as extra evidence only (TIFF support varies); do not fail solely on that
    const decode = await t.page.evaluate(async ([b64]) => {
      try {
        const img = new Image();
        img.src = `data:image/tiff;base64,${b64}`;
        await img.decode();
        return { ok: true, w: img.naturalWidth, h: img.naturalHeight };
      } catch (e) { return { ok: false, error: String(e).slice(0, 200) }; }
    }, [buf.toString('base64')]).catch((e) => ({ ok: false, error: String(e).slice(0, 200) }));
    t.note(`browser TIFF decode attempt: ${JSON.stringify(decode)}`);
    if (decode && decode.ok) {
      t.assert(decode.w === (usedCustomResize ? 48 : 96) && decode.h === (usedCustomResize ? 32 : 64), `browser decoded TIFF at expected size ${decode.w}x${decode.h}`);
    }
  } catch (e) {
    t.assert(false, `download semantic TIFF check failed: ${String(e).slice(0, 300)}`);
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);
}
