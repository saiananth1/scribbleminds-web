import fs from 'node:fs';
import path from 'node:path';

function tiffInfo(buf) {
  if (!buf || buf.length < 8) return null;
  const order = buf.subarray(0, 2).toString('ascii');
  let le;
  if (order === 'II') le = true;
  else if (order === 'MM') le = false;
  else return null;
  const u16 = (o) => (le ? buf.readUInt16LE(o) : buf.readUInt16BE(o));
  const u32 = (o) => (le ? buf.readUInt32LE(o) : buf.readUInt32BE(o));
  const magic = u16(2);
  if (magic !== 42) return null;
  const ifdOff = u32(4);
  if (!ifdOff || ifdOff + 2 > buf.length) return { endian: order, magic, w: null, h: null };
  const count = u16(ifdOff);
  let w = null, h = null, compression = null, bits = null;
  for (let i = 0; i < count; i++) {
    const e = ifdOff + 2 + i * 12;
    if (e + 12 > buf.length) break;
    const tag = u16(e);
    const type = u16(e + 2);
    const cnt = u32(e + 4);
    const typeSize = type === 3 ? 2 : type === 4 ? 4 : 1;
    // Inline only when the whole value fits in the 4-byte field; otherwise e+8 is an offset.
    const dataOff = typeSize * cnt <= 4 ? e + 8 : u32(e + 8);
    const readVal = (i) => {
      const o = dataOff + i * typeSize;
      if (o + typeSize > buf.length) return null;
      return type === 3 ? u16(o) : type === 4 ? u32(o) : buf[o];
    };
    const val = readVal(0);
    if (tag === 256) w = val;
    else if (tag === 257) h = val;
    else if (tag === 259) compression = val;
    else if (tag === 258) bits = cnt > 1 ? [readVal(0), readVal(1), readVal(2)].join(',') : val;
  }
  return { endian: order, magic, w, h, compression, bits, ifdEntries: count };
}

export default async function run(t) {
  const HEIC = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/phone-size.heic';

  // 1) Page loads with right heading/controls
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/convert heic to tiff/i.test(h), `heading is "Convert HEIC to TIFF" (got: ${h})`);
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'HEIC file picker present');
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`file accept: ${accept}`);
  t.assert(/heic/i.test(accept || ''), `file picker accepts HEIC (got: ${accept})`);
  const btnText = await t.page.locator('button[data-run]').first().textContent().catch(() => '');
  t.assert(/convert heic to tiff/i.test(btnText || ''), `primary button present (got: ${(btnText || '').trim()})`);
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
  await t.page.waitForTimeout(2000);
  const bodyAfterUpload = await t.page.evaluate(() => document.body.innerText.slice(0, 6000)).catch(() => '');
  t.note(`after upload mentions phone-size.heic: ${/phone-size\.heic/i.test(bodyAfterUpload)}`);
  t.assert(/phone-size\.heic/i.test(bodyAfterUpload), 'uploaded phone-size.heic shown on page');

  // Custom action: resize to 800x600 (keeps 4:3 ratio of 4032x3024)
  await t.fill('width', '800');
  await t.fill('height', '600');
  const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
  t.assert(wVal === '800' && hVal === '600', `custom size entered (width=${wVal}, height=${hVal})`);

  // 3) Run like a customer
  await t.clickButton(/convert heic to tiff/i);

  // Poll (not just waitSettled, which can false-positive on placeholder output)
  // until an error appears or a blob/download link reflecting our run is present.
  let settledKind = 'timeout';
  let errText = '';
  for (let i = 0; i < 120; i++) {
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
  const out = await t.page.evaluate(() => document.body.innerText.slice(0, 6000)).catch(() => '');
  t.note(`settled=${settledKind} err=${errText} bodySnippet=${out.slice(0, 800).replace(/\s+/g, ' ')}`);
  if (settledKind === 'error') {
    t.assert(false, `tool error: ${errText}`);
    return;
  }
  t.assert(settledKind === 'output', 'heic-to-tiff produced download link/output after Convert click');
  t.assert(/800\s*[×x]\s*600/i.test(out) || /ready to download/i.test(out), 'result area reflects our converted (800x600 / ready) output');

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
  const tiffDls = dl.filter((d) => /\.tiff?$/i.test(d.name || '') && d.bytes > 0);
  t.assert(tiffDls.length > 0, 'TIFF download captured via clickDownloadLink+saveDownloads');
  if (tiffDls.length) {
    const d = tiffDls[tiffDls.length - 1];
    t.assert(/phone-size\.tiff$/i.test(d.name || ''), `download filename is phone-size.tiff (got ${d.name})`);
    t.assert(d.bytes > 10000, `TIFF non-empty (${d.bytes} bytes, name=${d.name})`);
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'heic-to-tiff', d.name);
    const buf = fs.readFileSync(dlPath);
    const head = buf.subarray(0, 4).toString('hex');
    t.note(`TIFF head hex=${head} ascii=${buf.subarray(0, 4).toString('ascii')}`);
    t.assert((buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00) || (buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a), 'download magic is TIFF (II*\\0 or MM\\0*)');
    const info = tiffInfo(buf);
    t.note(`TIFF IFD: ${JSON.stringify(info)}`);
    t.assert(!!info, 'TIFF header/IFD parseable');
    if (info) {
      t.assert(info.w === 800 && info.h === 600, `output TIFF is custom 800x600 (got ${info.w}x${info.h})`);
      t.assert(info.bits === 8 || info.bits === '8,8,8' || info.bits === null, `TIFF bits-per-sample is 8-bit (got ${info.bits})`);
      t.assert(info.compression === 8 || info.compression === 32946, `TIFF compression is Deflate/ZIP (got ${info.compression})`);
    }
  }
}
