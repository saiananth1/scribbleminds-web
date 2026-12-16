import fs from 'node:fs';
import path from 'node:path';

function isAvif(buf) {
  if (!buf || buf.length < 12) return false;
  const box = buf.subarray(4, 8).toString('ascii');
  const head = buf.subarray(0, Math.min(buf.length, 64)).toString('latin1');
  return box === 'ftyp' && /avif|avis/.test(head);
}

function isTiff(buf) {
  if (!buf || buf.length < 8) return false;
  // II*\0 little-endian or MM\0* big-endian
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
        if (type === 3) val = u16(e + 8); // SHORT, inline in value field
        else if (type === 4) val = u32(e + 8); // LONG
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
      const statusEl = document.querySelector('[data-status], [data-wb-status]');
      const resultText = document.body ? document.body.innerText.slice(0, 4000) : '';
      return {
        dls,
        status: statusEl ? (statusEl.textContent || '').trim() : '',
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
  const base = process.env.TOOL_TEST_BASE || 'http://127.0.0.1:4361';

  // ---- Phase 0: generate a REAL AVIF input via the png-to-avif converter ----
  // No .avif fixture exists, so we manufacture one exactly like a customer would:
  // upload sample.png (480x300), resize to a distinctive 240x150, download .avif.
  await t.page.goto(`${base}/image-tools/png-to-avif/`, { timeout: 45000, waitUntil: 'domcontentloaded' });
  await t.page.waitForTimeout(800);
  const hGen = ((await t.heading()) || '').trim();
  t.note(`png-to-avif heading: ${hGen}`);
  t.assert(/convert png to avif/i.test(hGen), `generator heading is Convert PNG to AVIF (got: ${hGen})`);

  await t.uploadFirst(['sample.png']);
  await t.page.waitForTimeout(500);
  await t.fill('width', '240');
  await t.fill('height', '150');
  await t.fill('quality', '75');
  const gw = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
  const gh = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
  t.assert(gw === '240' && gh === '150', `generator custom size entered (got ${gw}x${gh})`);

  await t.clickButton(/convert png to avif/i);
  const genPoll = await pollForDownload(t, 'avif', 90000);
  t.note(`generator poll: ${genPoll.kind} error=${genPoll.error || ''} state=${JSON.stringify(genPoll.state?.dls || [])} status=${genPoll.state?.status || ''}`);
  if (genPoll.kind === 'error') { t.assert(false, `png-to-avif generation error: ${genPoll.error}`); return; }
  t.assert(genPoll.kind === 'output', 'png-to-avif generation produced an .avif download link');

  const clickedGen = await t.clickDownloadLink();
  t.assert(clickedGen, 'generator download link clicked');
  const genDl = await t.saveDownloads();
  t.note(`generator downloads: ${JSON.stringify(genDl)}`);
  const avifDl = genDl.find((d) => /\.avif$/i.test(d.name || '')) || genDl[0];
  t.assert(!!avifDl && avifDl.bytes > 500, `generated AVIF download non-empty (got ${JSON.stringify(avifDl)})`);
  if (!avifDl) return;

  const genPath = path.join(process.cwd(), '.scratch', 'downloads', 'avif-to-tiff', avifDl.name);
  let avifBuf;
  try { avifBuf = fs.readFileSync(genPath); } catch (e) { t.assert(false, `cannot read generated AVIF at ${genPath}: ${String(e).slice(0, 200)}`); return; }
  t.note(`generated AVIF head: ${avifBuf.subarray(0, 16).toString('latin1')} bytes=${avifBuf.length}`);
  t.assert(isAvif(avifBuf), 'generated input is a real AVIF (ftyp/avif magic)');
  t.assert(/\.avif$/i.test(avifDl.name || ''), `generated filename ends .avif (got ${avifDl.name})`);

  // Persist as a fixture for the main phase, then reset the shared downloads
  // array so waitSettled/polls for the main tool don't false-positive on it.
  const fixtureName = 'custom-avif-qa.avif';
  const fixturePath = path.join(t.fixtures, fixtureName);
  fs.copyFileSync(genPath, fixturePath);
  t.downloads.length = 0;

  // ---- Phase 1: the actual avif-to-tiff customer scenario ----
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/convert avif to tiff/i.test(h), `heading is "Convert AVIF to TIFF" (got: ${h})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'AVIF file picker present');
  const convertText = await t.page.locator('button[data-run], button[data-wb-run]').first().textContent().catch(() => '');
  t.assert(/convert avif to tiff/i.test(convertText || ''), `primary "Convert AVIF to TIFF" button present (got: ${(convertText || '').trim()})`);
  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  t.assert(hasWidth > 0 && hasHeight > 0, `width/height fields present (w=${hasWidth} h=${hasHeight})`);

  // PRIMARY real use case with OWN input: upload our generated 240x150 AVIF
  // (not Try sample), then customise resize to 120x75 (same 1.6 aspect).
  await t.uploadFirst([fixtureName]);
  await t.page.waitForTimeout(800);
  const bodyAfterUpload = await t.page.evaluate(() => document.body.innerText.slice(0, 3000)).catch(() => '');
  t.note(`after upload mentions custom-avif-qa.avif: ${/custom-avif-qa\.avif/i.test(bodyAfterUpload)}`);
  t.assert(/custom-avif-qa\.avif/i.test(bodyAfterUpload), 'uploaded AVIF filename shown on page');

  await t.fill('width', '120');
  await t.fill('height', '75');
  const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
  t.assert(wVal === '120' && hVal === '75', `custom resize entered (width=${wVal}, height=${hVal})`);

  // Run the tool the way a customer would
  await t.clickButton(/convert avif to tiff/i);

  // Poll until output reflects OUR custom input: a .tiff download link exists
  // and the result text mentions 120 x 75 — not placeholder/default output.
  const poll = await pollForDownload(t, 'tiff', 90000);
  t.note(`main poll: ${poll.kind} error=${poll.error || ''} dls=${JSON.stringify(poll.state?.dls || [])} status=${poll.state?.status || ''}`);
  if (poll.kind === 'error') { t.assert(false, `avif-to-tiff error: ${poll.error}`); return; }
  t.assert(poll.kind === 'output', 'conversion produced a .tiff download link');
  if (poll.state) {
    t.assert(/120/.test(poll.state.resultText || '') && /75/.test(poll.state.resultText || ''), 'result text mentions custom 120x75 dimensions');
  }

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  // clickDownloadLink may have clicked the first Download link; ensure a tiff download arrived
  await t.page.waitForTimeout(1000);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  const tiffDl = dl.find((d) => /\.(tiff|tif)$/i.test(d.name || '')) || dl[dl.length - 1];
  if (!tiffDl) { t.assert(false, 'no TIFF download found'); return; }
  t.assert(tiffDl.bytes > 1000, `download non-empty (${tiffDl.bytes} bytes, name=${tiffDl.name})`);
  t.assert(/\.(tiff|tif)$/i.test(tiffDl.name || ''), `download filename ends .tiff/.tif (got ${tiffDl.name})`);

  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'avif-to-tiff', tiffDl.name);
  try {
    const buf = fs.readFileSync(dlPath);
    t.note(`tiff head bytes: ${[...buf.subarray(0, 4)].join(',')} (${buf.subarray(0, 4).toString('latin1')})`);
    t.assert(isTiff(buf), 'download magic is TIFF (II*\\0 or MM\\0*)');
    const dims = tiffDimensions(buf);
    t.note(`tiff dimensions: ${JSON.stringify(dims)}`);
    t.assert(!!dims, 'TIFF IFD dimensions parseable');
    if (dims) t.assert(dims.w === 120 && dims.h === 75, `output resized to custom 120x75 (got ${dims.w}x${dims.h})`);
  } catch (e) {
    t.assert(false, `TIFF verification read failed: ${String(e).slice(0, 200)}`);
  }
}
