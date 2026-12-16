import fs from 'node:fs';
import path from 'node:path';

function isTiff(buf) {
  if (!buf || buf.length < 8) return false;
  return (buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00) ||
         (buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a);
}

async function pollForDownload(t, timeoutMs = 90000) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < timeoutMs) {
    const err = await t.errorText().catch(() => '');
    if (err) return { kind: 'error', error: err, state: last };
    last = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a[download]')];
      const dls = anchors.map((a) => ({
        download: a.getAttribute('download') || '',
        aria: a.getAttribute('aria-label') || '',
        text: (a.textContent || '').trim().slice(0, 200),
        href: (a.getAttribute('href') || '').slice(0, 40),
      })).filter((d) => d.download || d.aria);
      const resultText = document.body ? document.body.innerText.slice(0, 5000) : '';
      return {
        dls,
        hasAvif: dls.some((d) => /\.avif$/i.test(d.download) || /\.avif\b/i.test(d.aria)),
        resultText,
      };
    }).catch(() => null);
    if (last && last.hasAvif) return { kind: 'output', state: last };
    await t.page.waitForTimeout(500);
  }
  return { kind: 'timeout', state: last };
}

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/convert tiff to avif/i.test(h), `heading is "Convert TIFF to AVIF" (got: ${h})`);

  // Controls present
  const controls = await t.page.evaluate(() => {
    const inputs = [...document.querySelectorAll('input')].map((i) => ({
      type: i.type, name: i.getAttribute('name') || '', id: i.id || '',
      accept: i.getAttribute('accept') || '', value: i.value,
    }));
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    const body = document.body.innerText || '';
    return { inputs, btns, hasQualityLabel: /AVIF quality/i.test(body) };
  }).catch((e) => ({ error: String(e) }));
  t.note(`controls: ${JSON.stringify(controls).slice(0, 1500)}`);
  t.assert((controls.inputs || []).some((i) => i.type === 'file' && /\.tiff|\.tif/i.test(i.accept || '')), 'TIFF file upload input present');
  t.assert((controls.inputs || []).some((i) => i.name === 'width'), 'width field present');
  t.assert((controls.inputs || []).some((i) => i.name === 'height'), 'height field present');
  t.assert((controls.inputs || []).some((i) => i.name === 'quality'), 'quality field present');
  t.assert((controls.btns || []).some((b) => /convert tiff to avif/i.test(b)), 'Convert TIFF to AVIF button present');

  // --- Real custom input: repo's real RGBA TIFF fixture (48x24), copied to a distinctive name ---
  const srcPath = path.join(process.cwd(), 'tests', 'fixtures', 'image-tools', 'rgba.tiff');
  t.note(`source fixture: ${srcPath} exists=${fs.existsSync(srcPath)}`);
  t.assert(fs.existsSync(srcPath), `real TIFF fixture exists at ${srcPath}`);
  if (!fs.existsSync(srcPath)) return;
  const srcBuf = fs.readFileSync(srcPath);
  t.note(`source bytes=${srcBuf.length} head=${srcBuf.subarray(0, 4).toString('hex')}`);
  t.assert(isTiff(srcBuf), 'source fixture has TIFF magic (II*\\0 or MM\\0*)');
  t.assert(srcBuf.length > 1000, `source TIFF non-trivial (${srcBuf.length} bytes)`);

  const customName = 'custom-tiff-to-avif-qa7741.tiff';
  const customPath = path.join(t.fixtures, customName);
  fs.copyFileSync(srcPath, customPath);
  t.assert(fs.existsSync(customPath) && fs.readFileSync(customPath).length === srcBuf.length, `copied custom input to ${customPath}`);

  // --- Upload like a customer (not Try sample) ---
  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(800);

  let recognized = false;
  for (let i = 0; i < 20; i++) {
    const state = await t.page.evaluate((name) => {
      const txt = document.body.innerText || '';
      const btn = [...document.querySelectorAll('button')].find((b) => /convert tiff to avif/i.test(b.textContent || ''));
      return { hasName: txt.includes(name), btnDisabled: btn ? btn.disabled : null };
    }, customName).catch(() => null);
    t.note(`after-upload poll ${i}: ${JSON.stringify(state)}`);
    if (state && state.hasName) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognized, 'uploaded custom TIFF filename is shown/recognized');

  // --- Custom option changes (distinct from defaults/original 48x24) ---
  const W = 96, H = 48, Q = '90';
  await t.fill('width', String(W));
  await t.fill('height', String(H));
  await t.fill('quality', Q);
  const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
  const qVal = await t.page.locator('input[name="quality"]').inputValue().catch(() => '');
  t.note(`fields width=${wVal} height=${hVal} quality=${qVal}`);
  t.assert(wVal === String(W) && hVal === String(H), `custom resize entered ${W}x${H} (got ${wVal}x${hVal})`);
  t.assert(qVal === Q, `custom quality entered ${Q} (got "${qVal}")`);

  // --- Run primary action like a customer ---
  let clicked = false;
  try {
    const btn = t.page.getByRole('button', { name: /convert tiff to avif/i }).first();
    await btn.waitFor({ state: 'visible', timeout: 10000 });
    for (let i = 0; i < 20; i++) { if (await btn.isEnabled().catch(() => false)) break; await t.page.waitForTimeout(400); }
    await btn.click({ timeout: 5000 });
    clicked = true;
  } catch (e) {
    t.note(`primary click failed: ${String(e).slice(0, 300)}`);
  }
  t.note(`primary Convert TIFF to AVIF clicked: ${clicked}`);
  t.assert(clicked, 'clicked primary Convert TIFF to AVIF button');

  // --- Poll until output reflects OUR custom conversion (.avif download link), not placeholder ---
  const poll = await pollForDownload(t, 90000);
  t.note(`poll: ${poll.kind} error=${poll.error || ''} dls=${JSON.stringify(poll.state?.dls || [])}`);
  if (poll.kind === 'error') { t.assert(false, `tiff-to-avif error: ${poll.error}`); return; }
  t.assert(poll.kind === 'output', 'conversion produced a .avif download link');
  if (!poll.state?.dls?.some((d) => /\.avif$/i.test(d.download || ''))) {
    // still continue to download attempt; assertion above already records state
    t.note('avif download attr not in poll dls, will try clickDownloadLink anyway');
  }

  // --- Capture download like a customer ---
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${dlClicked}`);
  await t.page.waitForTimeout(1200);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink()+saveDownloads()');
  if (!saved.length) return;

  const avifDl = saved.find((d) => /\.avif$/i.test(d.name || '')) || saved[saved.length - 1];
  t.assert(avifDl.bytes > 0, `download non-empty (${avifDl.bytes} bytes, name=${avifDl.name})`);
  t.assert(/\.avif$/i.test(avifDl.name || ''), `download filename ends .avif (got ${avifDl.name})`);
  t.assert(/custom-tiff-to-avif-qa7741/i.test(avifDl.name || ''), `download basename derived from custom input (got ${avifDl.name})`);

  // --- Semantic verification of downloaded bytes ---
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'tiff-to-avif', avifDl.name);
  t.assert(fs.existsSync(dlPath), `downloaded file readable at ${dlPath}`);
  if (!fs.existsSync(dlPath)) return;
  const buf = fs.readFileSync(dlPath);
  const ftyp = buf.length >= 12 ? buf.subarray(4, 8).toString('ascii') : '';
  const brand = buf.length >= 12 ? buf.subarray(8, 12).toString('ascii') : '';
  t.note(`avif header ftyp="${ftyp}" brand="${brand}" bytes=${buf.length} hex=${buf.subarray(0, 16).toString('hex')}`);
  t.assert(ftyp === 'ftyp', `AVIF ISOBMFF ftyp box present (got "${ftyp}")`);
  t.assert(/avif|avis|mif1|msf1|miaf/i.test(brand), `AVIF brand present (got "${brand}")`);
  t.assert(buf.length > 100, `AVIF download >100 bytes (got ${buf.length})`);

  // ispe dimensions must match our custom resize 96x48 (not source 48x24, not default)
  const idx = buf.indexOf(Buffer.from('ispe'));
  let dims = null;
  if (idx >= 0 && buf.length >= idx + 16) {
    dims = { w: buf.readUInt32BE(idx + 8), h: buf.readUInt32BE(idx + 12) };
  }
  t.note(`ispe dims: ${JSON.stringify(dims)} idx=${idx}`);
  t.assert(dims && dims.w === W && dims.h === H, `AVIF dimensions match custom resize ${W}x${H} (got ${dims ? dims.w + 'x' + dims.h : 'none'})`);
}
