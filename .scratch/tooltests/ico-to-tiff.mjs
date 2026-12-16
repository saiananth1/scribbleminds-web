import fs from 'node:fs';
import path from 'node:path';

function isTiff(buf) {
  if (!buf || buf.length < 8) return false;
  return (buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00) ||
         (buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a);
}

function tiffDimensions(buf) {
  if (!isTiff(buf)) return null;
  const le = buf[0] === 0x49;
  const u16 = (o) => le ? buf.readUInt16LE(o) : buf.readUInt16BE(o);
  const u32 = (o) => le ? buf.readUInt32LE(o) : buf.readUInt32BE(o);
  try {
    const ifdOffset = u32(4);
    if (ifdOffset + 2 > buf.length) return null;
    const count = u16(ifdOffset);
    let w = null, h = null;
    for (let i = 0; i < count; i++) {
      const e = ifdOffset + 2 + i * 12;
      if (e + 12 > buf.length) break;
      const tag = u16(e);
      const type = u16(e + 2);
      const cnt = u32(e + 4);
      let val = null;
      if (cnt >= 1) {
        if (type === 3) val = u16(e + 8);
        else if (type === 4) val = u32(e + 8);
        else if (type === 1) val = buf[e + 8];
      }
      if (tag === 256) w = val;
      if (tag === 257) h = val;
    }
    if (w != null && h != null) return { w, h };
    return null;
  } catch { return null; }
}

async function pollForDownload(t, ext, timeoutMs = 90000) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < timeoutMs) {
    const err = await t.errorText().catch(() => '');
    if (err) return { kind: 'error', error: err, state: last };
    last = await t.page.evaluate((ext) => {
      const anchors = [...document.querySelectorAll('a[download]')];
      const dls = anchors.map((a) => ({
        download: a.getAttribute('download') || '',
        aria: a.getAttribute('aria-label') || '',
        text: (a.textContent || '').trim().slice(0, 200),
        href: (a.getAttribute('href') || '').slice(0, 40),
      })).filter((d) => d.download || d.aria);
      const resultText = document.body ? document.body.innerText.slice(0, 4000) : '';
      return {
        dls,
        hasExt: dls.some((d) => new RegExp('\\.' + ext + '$', 'i').test(d.download) || new RegExp('\\.' + ext + '\\b', 'i').test(d.aria)),
        resultText,
      };
    }, ext).catch(() => null);
    if (last && last.hasExt) return { kind: 'output', state: last };
    await t.page.waitForTimeout(500);
  }
  return { kind: 'timeout', state: last };
}

export default async function run(t) {
  const multiPath = path.join(process.cwd(), 'tests', 'fixtures', 'image-tools', 'multi-size-smallest-first.ico');
  const redPath = path.join(process.cwd(), 'tests', 'fixtures', 'image-tools', 'red-and-transparent.ico');
  t.assert(fs.existsSync(multiPath), `multi-size ICO fixture exists at ${multiPath}`);
  t.assert(fs.existsSync(redPath), `red ICO fixture exists at ${redPath}`);
  if (fs.existsSync(multiPath)) {
    const b = fs.readFileSync(multiPath);
    t.note(`multi ICO bytes=${b.length} head=${b.subarray(0,4).toString('hex')}`);
    t.assert(b.length > 100 && b[2] === 1 && b[3] === 0, 'multi fixture is a real ICO (type=1)');
  }

  // ---- Phase 1: loads, PRIMARY real use with OWN input (not Try sample) ----
  // multi-size-smallest-first.ico: entries 16x16 first, 48x48 second.
  // Tool claims it exports the LARGEST embedded image -> expect 48x48 original size.
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/convert ico to tiff/i.test(h), `heading is "Convert ICO to TIFF" (got: ${h})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'ICO file picker present');
  const convertText = await t.page.locator('button[data-run], button[data-wb-run]').first().textContent().catch(() => '');
  t.note(`primary button text: ${(convertText || '').trim()}`);
  t.assert(/convert ico to tiff/i.test(convertText || ''), `primary "Convert ICO to TIFF" button present (got: ${(convertText || '').trim()})`);
  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  t.assert(hasWidth > 0 && hasHeight > 0, `width/height fields present (w=${hasWidth} h=${hasHeight})`);

  await t.uploadFirst([multiPath]);
  await t.page.waitForTimeout(800);
  const bodyAfterUpload = await t.page.evaluate(() => document.body.innerText.slice(0, 3000)).catch(() => '');
  t.assert(/multi-size-smallest-first\.ico/i.test(bodyAfterUpload), 'uploaded ICO filename shown on page');

  await t.clickButton(/convert ico to tiff/i);

  const poll = await pollForDownload(t, 'tif{1,2}', 90000);
  t.note(`phase1 poll: ${poll.kind} error=${poll.error || ''} dls=${JSON.stringify(poll.state?.dls || [])}`);
  if (poll.kind === 'error') { t.assert(false, `ico-to-tiff phase1 error: ${poll.error}`); return; }
  t.assert(poll.kind === 'output', 'phase1 conversion produced a .tiff download link');

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'phase1 download link clicked');
  await t.page.waitForTimeout(1000);
  const dl = await t.saveDownloads();
  t.note(`phase1 downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'phase1 download captured via clickDownloadLink+saveDownloads');
  const tiffDl = dl.find((d) => /\.(tiff|tif)$/i.test(d.name || '')) || dl[dl.length - 1];
  if (!tiffDl) { t.assert(false, 'phase1 no TIFF download found'); return; }
  t.assert(tiffDl.bytes > 100, `phase1 download non-empty (${tiffDl.bytes} bytes, name=${tiffDl.name})`);
  t.assert(/\.(tiff|tif)$/i.test(tiffDl.name || ''), `phase1 filename ends .tiff/.tif (got ${tiffDl.name})`);

  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'ico-to-tiff', tiffDl.name);
  try {
    const buf = fs.readFileSync(dlPath);
    t.note(`phase1 tiff head: ${[...buf.subarray(0,4)].join(',')} bytes=${buf.length}`);
    t.assert(isTiff(buf), 'phase1 download magic is TIFF (II*\\0 or MM\\0*)');
    const dims = tiffDimensions(buf);
    t.note(`phase1 tiff dimensions: ${JSON.stringify(dims)}`);
    t.assert(!!dims, 'phase1 TIFF IFD dimensions parseable');
    if (dims) t.assert(dims.w === 48 && dims.h === 48, `phase1 exported LARGEST 48x48 entry (not first 16x16) got ${dims.w}x${dims.h}`);
  } catch (e) {
    t.assert(false, `phase1 TIFF verification read failed: ${String(e).slice(0, 200)}`);
  }

  // Reset downloads so phase2 poll/download does not reuse phase1 file
  t.downloads.length = 0;

  // ---- Phase 2: custom action beyond default/sample ----
  // Upload own red-and-transparent.ico (48x24 single entry), resize to distinctive 24x12.
  await t.goto();
  const h2 = ((await t.heading()) || '').trim();
  t.assert(/convert ico to tiff/i.test(h2), `phase2 reload heading Convert ICO to TIFF (got: ${h2})`);
  await t.uploadFirst([redPath]);
  await t.page.waitForTimeout(800);
  const body2 = await t.page.evaluate(() => document.body.innerText.slice(0, 3000)).catch(() => '');
  t.assert(/red-and-transparent\.ico/i.test(body2), 'phase2 uploaded ICO filename shown');

  await t.fill('width', '24');
  await t.fill('height', '12');
  const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
  t.assert(wVal === '24' && hVal === '12', `phase2 custom resize entered (width=${wVal}, height=${hVal})`);

  await t.clickButton(/convert ico to tiff/i);
  const poll2 = await pollForDownload(t, 'tif{1,2}', 90000);
  t.note(`phase2 poll: ${poll2.kind} error=${poll2.error || ''} dls=${JSON.stringify(poll2.state?.dls || [])}`);
  if (poll2.kind === 'error') { t.assert(false, `ico-to-tiff phase2 error: ${poll2.error}`); return; }
  t.assert(poll2.kind === 'output', 'phase2 conversion produced a .tiff download link');
  if (poll2.state) {
    t.assert(/24/.test(poll2.state.resultText || '') && /12/.test(poll2.state.resultText || ''), 'phase2 result text mentions custom 24x12 dimensions');
  }

  const clicked2 = await t.clickDownloadLink();
  t.assert(clicked2, 'phase2 download link clicked');
  await t.page.waitForTimeout(1000);
  const dl2 = await t.saveDownloads();
  t.note(`phase2 downloads: ${JSON.stringify(dl2)}`);
  t.assert(dl2.length > 0, 'phase2 download captured');
  const tiffDl2 = dl2.find((d) => /\.(tiff|tif)$/i.test(d.name || '')) || dl2[dl2.length - 1];
  if (!tiffDl2) { t.assert(false, 'phase2 no TIFF download found'); return; }
  t.assert(tiffDl2.bytes > 100, `phase2 download non-empty (${tiffDl2.bytes} bytes, name=${tiffDl2.name})`);
  t.assert(/\.(tiff|tif)$/i.test(tiffDl2.name || ''), `phase2 filename ends .tiff/.tif (got ${tiffDl2.name})`);

  const dlPath2 = path.join(process.cwd(), '.scratch', 'downloads', 'ico-to-tiff', tiffDl2.name);
  try {
    const buf2 = fs.readFileSync(dlPath2);
    // saveDownloads iterates all downloads; if phase1 file re-saved same name could overwrite - check by dims below
    t.note(`phase2 tiff head: ${[...buf2.subarray(0,4)].join(',')} bytes=${buf2.length}`);
    t.assert(isTiff(buf2), 'phase2 download magic is TIFF (II*\\0 or MM\\0*)');
    const dims2 = tiffDimensions(buf2);
    t.note(`phase2 tiff dimensions: ${JSON.stringify(dims2)}`);
    t.assert(!!dims2, 'phase2 TIFF IFD dimensions parseable');
    if (dims2) t.assert(dims2.w === 24 && dims2.h === 12, `phase2 output resized to custom 24x12 (got ${dims2.w}x${dims2.h})`);
  } catch (e) {
    t.assert(false, `phase2 TIFF verification read failed: ${String(e).slice(0, 200)}`);
  }
}
