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
    const off = u32(4);
    if (off + 2 > buf.length) return null;
    const count = u16(off);
    let w = null, h = null;
    for (let i = 0; i < count; i++) {
      const e = off + 2 + i * 12;
      if (e + 12 > buf.length) break;
      const tag = u16(e), type = u16(e + 2), cnt = u32(e + 4);
      let val = null;
      if (cnt >= 1) {
        if (type === 3) val = u16(e + 8);
        else if (type === 4) val = u32(e + 8);
        else if (type === 1) val = buf[e + 8];
      }
      if (tag === 256) w = val;
      if (tag === 257) h = val;
    }
    return (w != null && h != null) ? { w, h } : null;
  } catch { return null; }
}
function pngDims(buf) {
  if (!buf || buf.length < 24 || buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);
  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/convert tiff to png/i.test(heading), `heading is Convert TIFF to PNG (got: ${heading})`);

  const controls = await t.page.evaluate(() => ({
    fileInputs: document.querySelectorAll('input[type="file"]').length,
    accept: document.querySelector('input[type="file"]')?.getAttribute('accept') || '',
    buttons: [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim().slice(0, 120)),
    runText: document.querySelector('[data-run]')?.textContent?.trim() || '',
    bodyStart: document.body ? document.body.innerText.slice(0, 3000) : '',
  })).catch(() => ({}));
  t.note(`controls=${JSON.stringify(controls).slice(0, 1500)}`);
  t.assert(controls.fileInputs > 0, 'TIFF file picker present');
  t.assert(/tiff|tif/i.test(controls.accept || '') || /\.tiff/i.test(controls.bodyStart || ''), `file input accepts TIFF (accept=${controls.accept})`);
  t.assert(/convert tiff to png/i.test(controls.runText || '') || (controls.buttons || []).some((b) => /convert tiff to png/i.test(b)), `primary Convert TIFF to PNG button present (run=${controls.runText})`);

  // --- OWN realistic input: real TIFF fixture from tests/fixtures/image-tools/rgba.tiff ---
  // (48x24 RGBA TIFF, sips-verified). Copied under a distinctive customer filename; bytes are genuine, not faked.
  const SRC = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/rgba.tiff';
  t.assert(fs.existsSync(SRC), `real TIFF fixture exists: ${SRC}`);
  if (!fs.existsSync(SRC)) return;
  const srcBuf = fs.readFileSync(SRC);
  const srcDims = tiffDimensions(srcBuf);
  t.note(`source rgba.tiff bytes=${srcBuf.length} head=${[...srcBuf.subarray(0,4)].join(',')} dims=${JSON.stringify(srcDims)}`);
  t.assert(srcBuf.length > 1000 && isTiff(srcBuf), `source is genuine TIFF (II* magic, ${srcBuf.length} bytes)`);
  t.assert(srcDims && srcDims.w === 48 && srcDims.h === 24, `source TIFF IFD dimensions 48x24 (got ${srcDims && srcDims.w}x${srcDims && srcDims.h})`);

  const customName = 'custom-tiff-to-png-qa7741.tiff';
  const customPath = path.join(t.fixtures, customName);
  fs.copyFileSync(SRC, customPath);
  const customBuf = fs.readFileSync(customPath);
  t.assert(isTiff(customBuf) && customBuf.length === srcBuf.length, `copied custom input ${customName} is genuine TIFF (${customBuf.length} bytes)`);

  await t.uploadFirst([customPath]);
  let recognized = false;
  let label = '';
  for (let i = 0; i < 40; i++) {
    label = await t.page.evaluate((n) => {
      const txt = document.body ? document.body.innerText.slice(0, 4000) : '';
      const inp = document.querySelector('input[type="file"]');
      return { hasName: txt.includes(n), inputName: inp && inp.files && inp.files[0] ? inp.files[0].name : '', txt };
    }, customName).catch(() => null);
    if (label && (label.hasName || label.inputName === customName)) { recognized = true; break; }
    await t.page.waitForTimeout(300);
  }
  t.note(`after upload recognized=${recognized} inputName=${label && label.inputName}`);
  t.assert(recognized, 'UI shows uploaded custom-tiff-to-png-qa7741.tiff filename');

  // Custom action: resize to 96x48 (exact 2x upscale of 48x24, preserves 2:1 ratio; proves our params were used)
  const EXPECT_W = 96, EXPECT_H = 48;
  const hasW = await t.page.locator('input[name="width"]').count();
  const hasH = await t.page.locator('input[name="height"]').count();
  t.note(`width/height fields w=${hasW} h=${hasH}`);
  t.assert(hasW > 0 && hasH > 0, 'width/height resize fields present');
  if (!hasW || !hasH) return;
  await t.fill('width', String(EXPECT_W));
  await t.fill('height', String(EXPECT_H));
  const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
  t.assert(wVal === String(EXPECT_W) && hVal === String(EXPECT_H), `custom resize entered ${EXPECT_W}x${EXPECT_H} (width=${wVal}, height=${hVal})`);

  // --- Run like a customer ---
  await t.clickButton(/Convert TIFF to PNG/i);
  t.note('clicked Convert TIFF to PNG');

  // Poll until a real download reflects OUR run (stem or 96) — avoid placeholder false-positive from waitSettled()
  let settledKind = 'timeout';
  let lastState = null;
  let dlSeenAt = 0;
  const stem = 'custom-tiff-to-png-qa7741';
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    const err = await t.errorText().catch(() => '');
    if (err) { settledKind = 'error'; lastState = { error: err }; break; }
    lastState = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      const dls = anchors.map((a) => ({
        download: a.getAttribute('download') || '',
        aria: a.getAttribute('aria-label') || '',
        text: (a.textContent || '').trim().slice(0, 200),
        href: (a.getAttribute('href') || '').slice(0, 80),
      })).filter((d) => /download/i.test(d.text) || d.download || /download/i.test(d.aria));
      return {
        dls,
        buttons: [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim().slice(0, 120)),
        body: document.body ? document.body.innerText.slice(0, 6000) : '',
        output: (document.querySelector('[data-wb-output]')?.textContent || '').trim(),
      };
    }).catch(() => null);
    if (lastState) {
      const hasPngDl = lastState.dls.some((d) => /\.png/i.test(d.download || '') || /\.png/i.test(d.aria || '') || ((d.href || '').startsWith('blob:') && /download/i.test(d.text || '')));
      const stemSeen = lastState.dls.some((d) => /custom-tiff-to-png-qa7741/i.test(d.download || '') || /custom-tiff-to-png-qa7741/i.test(d.aria || '')) || /custom-tiff-to-png-qa7741/i.test(lastState.body || '') && /download/i.test(lastState.body || '');
      const sizeSeen = /96/.test(lastState.body || '') || /96/.test(lastState.output || '');
      if (hasPngDl && (stemSeen || sizeSeen)) { settledKind = 'output'; break; }
      if (hasPngDl) {
        if (!dlSeenAt) dlSeenAt = Date.now();
        // Blob download present for a while but no stem/size text (naming variants): accept; downloaded IHDR dims below are the semantic proof.
        if (Date.now() - dlSeenAt > 10000) { settledKind = 'output'; t.note('accepted blob PNG download after 10s without stem/size text'); break; }
      }
    }
    if (t.downloads && t.downloads.length) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`poll settled=${settledKind} state=${JSON.stringify(lastState).slice(0, 1200)}`);
  if (settledKind === 'error') { t.assert(false, `tiff-to-png error: ${lastState && lastState.error}`); return; }
  t.assert(settledKind === 'output', 'conversion produced a PNG download/result reflecting my custom TIFF + 96x48 resize');

  // --- Download via harness + verify semantically ---
  let clicked = await t.clickDownloadLink(/Download/i).catch(() => false);
  t.note(`clickDownloadLink=${clicked}`);
  if (!clicked) {
    const btn = t.page.getByRole('button', { name: /download/i }).first();
    if (await btn.count()) { await btn.click().catch(() => {}); clicked = true; t.note('clicked Download button fallback'); }
  }
  t.assert(clicked, 'download link/button clicked');
  await t.page.waitForTimeout(1200);
  for (let i = 0; i < 20 && t.downloads.length === 0; i++) await t.page.waitForTimeout(500);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'a download was captured via clickDownloadLink+saveDownloads');
  const pngDl = saved.find((d) => /\.png$/i.test(d.name || '')) || saved[saved.length - 1];
  if (!pngDl) { t.assert(false, 'no PNG download found'); return; }
  t.assert(pngDl.bytes > 100, `download non-empty (${pngDl.bytes} bytes, name=${pngDl.name})`);
  t.assert(pngDl.magic === 'png', `download magic is png (got ${pngDl.magic})`);
  t.assert(/\.png$/i.test(pngDl.name || ''), `download filename ends .png (got ${pngDl.name})`);
  t.assert(/custom-tiff-to-png-qa7741/i.test(pngDl.name || ''), `download filename derived from my custom input stem (got ${pngDl.name})`);

  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', t.slug, pngDl.name);
  let buf;
  try { buf = fs.readFileSync(dlPath); }
  catch (e) { t.assert(false, `cannot read downloaded PNG at ${dlPath}: ${String(e).slice(0, 200)}`); return; }
  t.note(`png head=${[...buf.subarray(0,8)].join(',')} bytes=${buf.length}`);
  t.assert(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47, 'download has PNG signature 89 50 4E 47');
  t.assert(buf.subarray(12, 16).toString('ascii') === 'IHDR', 'first PNG chunk is IHDR');
  t.assert(!isTiff(buf), 'download is not still TIFF');
  const dims = pngDims(buf);
  t.note(`png IHDR dims=${JSON.stringify(dims)} expected ${EXPECT_W}x${EXPECT_H}`);
  t.assert(!!dims, 'PNG IHDR dimensions parseable');
  if (dims) t.assert(dims.w === EXPECT_W && dims.h === EXPECT_H, `output PNG resized to custom ${EXPECT_W}x${EXPECT_H} (got ${dims.w}x${dims.h}, source was 48x24)`);
}
