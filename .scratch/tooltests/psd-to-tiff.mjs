import fs from 'node:fs';
import path from 'node:path';

function isTiff(buf) {
  if (!buf || buf.length < 8) return false;
  return (buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00) ||
         (buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a);
}
function tiffInfo(buf) {
  if (!isTiff(buf)) return null;
  const le = buf[0] === 0x49;
  const u16 = (o) => le ? buf.readUInt16LE(o) : buf.readUInt16BE(o);
  const u32 = (o) => le ? buf.readUInt32LE(o) : buf.readUInt32BE(o);
  try {
    const ifdOffset = u32(4);
    if (ifdOffset + 2 > buf.length) return null;
    const count = u16(ifdOffset);
    let w = null, h = null, compression = null, bits = null;
    for (let i = 0; i < count; i++) {
      const e = ifdOffset + 2 + i * 12;
      if (e + 12 > buf.length) break;
      const tag = u16(e); const type = u16(e + 2); const cnt = u32(e + 4);
      let val = null;
      if (cnt >= 1) {
        if (type === 3) val = u16(e + 8);
        else if (type === 4) val = u32(e + 8);
        else if (type === 1) val = buf[e + 8];
        else if (type === 5 && cnt >= 1) val = u32(e + 8);
      }
      if (tag === 256) w = val;
      if (tag === 257) h = val;
      if (tag === 259) compression = val;
      if (tag === 258) bits = val;
    }
    return { w, h, compression, bits };
  } catch { return null; }
}

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/convert psd to tiff/i.test(h), `heading is "Convert PSD to TIFF" (got: ${h})`);

  const controls = await t.page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim().slice(0, 120)).filter(Boolean);
    const inputs = [...document.querySelectorAll('input')].map((i) => ({
      type: i.type, name: i.getAttribute('name') || '', accept: i.getAttribute('accept') || '',
    }));
    const body = document.body.innerText || '';
    return { btns, inputs, bodyStart: body.slice(0, 2500) };
  }).catch((e) => ({ error: String(e), btns: [], inputs: [], bodyStart: '' }));
  t.note(`controls: ${JSON.stringify(controls).slice(0, 1800)}`);
  t.assert((controls.inputs || []).some((i) => i.type === 'file'), 'PSD file upload input present');
  t.assert(/\.psd|photoshop/i.test((controls.inputs || []).map((i) => i.accept).join(' ')) || /PSD \(/.test(controls.bodyStart || ''),
    `file input/body indicates PSD source (accepts=${JSON.stringify((controls.inputs || []).map((i) => i.accept))})`);
  t.assert(/TIFF/.test(controls.bodyStart || ''), 'page mentions TIFF target');
  t.assert(/choose psd|drag.*psd|psd \(/i.test(controls.bodyStart || ''), 'source upload instructions visible');
  t.assert((controls.btns || []).some((b) => /convert psd to tiff/i.test(b)) || /convert psd to tiff/i.test(controls.bodyStart || ''),
    `primary Convert control hint present (buttons=${JSON.stringify(controls.btns)})`);

  // --- Custom realistic PSD input: genuine repo fixture copied under a distinctive name ---
  // (Not Try sample, not faked bytes: byte-identical copy of tests/fixtures/image-tools/layers.psd)
  const srcPsd = path.join(process.cwd(), 'tests/fixtures/image-tools/layers.psd');
  const customName = 'custom-psd-to-tiff-qa7741.psd';
  const customStem = 'custom-psd-to-tiff-qa7741';
  const customPath = path.join(t.fixtures, customName);
  t.assert(fs.existsSync(srcPsd), `real PSD fixture exists at ${srcPsd}`);
  if (!fs.existsSync(srcPsd)) return;
  fs.copyFileSync(srcPsd, customPath);
  const psdBuf = fs.readFileSync(customPath);
  const magic = psdBuf.subarray(0, 4).toString('ascii');
  const psdChannels = psdBuf.readUInt16BE(12);
  const psdH = psdBuf.readUInt32BE(14);
  const psdW = psdBuf.readUInt32BE(18);
  const psdDepth = psdBuf.readUInt16BE(22);
  const psdMode = psdBuf.readUInt16BE(24);
  t.note(`custom psd: ${customPath} ${psdBuf.length}B magic=${magic} ch=${psdChannels} header ${psdW}x${psdH} depth=${psdDepth} mode=${psdMode}`);
  t.assert(magic === '8BPS', `custom input is real PSD (8BPS magic, got "${magic}")`);
  t.assert(psdBuf.length === 908, `custom PSD is the 908-byte fixture copy (got ${psdBuf.length})`);
  t.assert(psdW === 48 && psdH === 24, `PSD header dimensions 48x24 (got ${psdW}x${psdH})`);
  t.assert(psdDepth === 8 && psdMode === 3, `PSD is 8-bit RGB per header (depth=${psdDepth} mode=${psdMode})`);

  // --- Upload like a customer ---
  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(800);

  let recognized = false;
  for (let i = 0; i < 24; i++) {
    const state = await t.page.evaluate((name) => {
      const txt = document.body.innerText || '';
      const btn = [...document.querySelectorAll('button')].find((b) => /convert psd to tiff/i.test(b.textContent || ''));
      return { hasName: txt.includes(name), btnPresent: !!btn, btnDisabled: btn ? btn.disabled : null };
    }, customName).catch(() => null);
    t.note(`after-upload poll ${i}: ${JSON.stringify(state)}`);
    if (state && state.hasName) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognized, 'uploaded custom PSD filename is shown/recognized');

  // --- Custom parameter change IF this build exposes size fields after upload ---
  let expectedW = 48, expectedH = 24;
  const fieldsAfter = await t.page.evaluate(() => ({
    hasWidth: !!document.querySelector('input[name="width"]'),
    hasHeight: !!document.querySelector('input[name="height"]'),
    hasQuality: !!document.querySelector('input[name="quality"]'),
    names: [...document.querySelectorAll('input')].map((i) => i.getAttribute('name') || i.type),
  })).catch(() => ({}));
  t.note(`fields after upload: ${JSON.stringify(fieldsAfter)}`);
  if (fieldsAfter.hasWidth && fieldsAfter.hasHeight) {
    try {
      await t.fill('width', '24');
      await t.fill('height', '12');
      const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
      const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
      t.note(`width/height set: ${wVal}/${hVal}`);
      t.assert(wVal === '24' && hVal === '12', `custom output size entered 24x12 (got ${wVal}x${hVal})`);
      if (wVal === '24' && hVal === '12') { expectedW = 24; expectedH = 12; }
    } catch (e) { t.note(`fill width/height failed: ${String(e).slice(0, 250)}`); }
  } else {
    t.note('no width/height resize fields on this build — expecting original 48x24 output (fixed pipeline)');
  }
  if (fieldsAfter.hasQuality) {
    try {
      await t.fill('quality', '90');
      const qVal = await t.page.locator('input[name="quality"]').first().inputValue().catch(() => '');
      t.note(`quality set: ${qVal}`);
      t.assert(qVal === '90', `custom quality 90 entered (got "${qVal}")`);
    } catch (e) { t.note(`fill quality failed: ${String(e).slice(0, 250)}`); }
  }

  // --- Click primary Convert like a customer ---
  let clicked = false;
  try {
    const btn = t.page.getByRole('button', { name: /convert psd to tiff/i }).first();
    await btn.waitFor({ state: 'visible', timeout: 10000 });
    for (let i = 0; i < 20; i++) { if (await btn.isEnabled().catch(() => false)) break; await t.page.waitForTimeout(400); }
    await btn.click({ timeout: 5000 });
    clicked = true;
  } catch (e) {
    t.note(`primary click failed: ${String(e).slice(0, 300)}`);
  }
  t.note(`primary Convert clicked: ${clicked}`);
  t.assert(clicked, 'clicked primary Convert PSD to TIFF button');

  // --- Poll until output reflects OUR custom conversion (not placeholder/sample) ---
  let settled = null;
  for (let i = 0; i < 120; i++) {
    const err = await t.errorText().catch(() => '');
    const info = await t.page.evaluate((stem) => {
      const anchors = [...document.querySelectorAll('a')];
      const dls = anchors.map((a) => ({
        download: a.getAttribute('download') || '',
        aria: a.getAttribute('aria-label') || '',
        text: (a.textContent || '').trim().slice(0, 200),
        href: (a.getAttribute('href') || '').slice(0, 60),
      })).filter((d) => /download/i.test(d.text) || d.download || /download/i.test(d.aria));
      const txt = document.body.innerText || '';
      const reStem = new RegExp(stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      return {
        dls,
        mentionsCustomTiff: new RegExp(stem + '\\.tiff', 'i').test(txt) || dls.some((d) => reStem.test(d.download) && /\.tiff/i.test(d.download)),
        ready: /ready to download|your image is ready|your result/i.test(txt),
        outputText: (document.querySelector('[data-wb-output]')?.textContent || '').trim().slice(0, 400),
        snippet: txt.slice(Math.max(0, txt.toLowerCase().indexOf(stem.toLowerCase()) - 20), Math.max(0, txt.toLowerCase().indexOf(stem.toLowerCase()) - 20) + 400),
      };
    }, customStem).catch(() => null);
    if (err) { settled = { kind: 'error', error: err, info }; break; }
    if (info && info.mentionsCustomTiff && (info.dls.length || info.ready)) { settled = { kind: 'output', info }; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled: ${JSON.stringify(settled)?.slice(0, 1200)}`);
  if (settled && settled.kind === 'error') { t.assert(false, `tool error: ${settled.error}`); return; }
  t.assert(!!settled && settled.kind === 'output', `produced output reflecting custom input stem (kind=${settled && settled.kind})`);
  if (!settled || settled.kind !== 'output') return;

  if (settled.info) {
    t.assert(settled.info.mentionsCustomTiff, 'result mentions custom-psd-to-tiff-qa7741.tiff derived from uploaded file');
  }

  // --- Capture download like a customer ---
  let dlClicked = await t.clickDownloadLink(/Download/i).catch(() => false);
  t.note(`clickDownloadLink=${dlClicked}`);
  if (!dlClicked) {
    const btn = t.page.getByRole('button', { name: /download/i }).first();
    if (await btn.count()) { await btn.click().catch(() => {}); dlClicked = true; t.note('clicked Download button fallback'); }
  }
  await t.page.waitForTimeout(1200);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'a download was captured via clickDownloadLink+saveDownloads');
  t.assert(dlClicked || saved.length > 0, 'download link/button was clickable / download captured');
  if (!saved.length) return;

  t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
  const tiffDl = saved.find((d) => /\.tiff$/i.test(d.name || '')) || saved[saved.length - 1];
  t.assert(/\.(tiff|tif)$/i.test(tiffDl.name || ''), `download filename ends .tiff (got ${tiffDl.name})`);
  t.assert(new RegExp('^' + customStem + '\\.tiff$', 'i').test(tiffDl.name || ''), `download filename is exactly custom stem + .tiff (got ${tiffDl.name})`);
  t.assert(tiffDl.bytes > 100, `download >100 bytes (got ${tiffDl.bytes})`);

  // --- Semantic verification: TIFF magic + IFD dimensions from the delivered file ---
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', t.slug, tiffDl.name);
  let buf;
  try { buf = fs.readFileSync(dlPath); }
  catch (e) { t.assert(false, `cannot read TIFF at ${dlPath}: ${String(e).slice(0, 200)}`); return; }
  t.note(`tiff head hex=${buf.subarray(0, 8).toString('hex')} bytes=${buf.length}`);
  t.assert(buf.length === tiffDl.bytes && buf.length > 100, 'downloaded file readable and matches saved size');
  t.assert(isTiff(buf), 'download magic is TIFF (II*\\0 little-endian or MM\\0* big-endian)');
  t.assert(buf.subarray(0, 4).toString('ascii') !== '8BPS', 'download is not still PSD');
  t.assert(!(buf[0] === 0x89 && buf[1] === 0x50), 'download is not PNG');
  const info = tiffInfo(buf);
  t.note(`tiff IFD: ${JSON.stringify(info)} expected dims ${expectedW}x${expectedH}`);
  t.assert(!!info && info.w != null && info.h != null, 'TIFF IFD width/height tags parseable');
  if (info) t.assert(info.w === expectedW && info.h === expectedH, `output TIFF dimensions match expected ${expectedW}x${expectedH} (got ${info.w}x${info.h})`);
}
