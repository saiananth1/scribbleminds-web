import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  // Real customer input: the genuine Canon EOS 20D CR2 fixture in the repo
  // (not the Try-sample placeholder). Verify on disk first that it is a real CR2.
  const cr2Path = path.join(process.cwd(), 'tests', 'fixtures', 'image-tools', 'canon-eos-20d.cr2');
  let srcBytes = 0;
  let srcMagic = '';
  try {
    const st = fs.statSync(cr2Path);
    srcBytes = st.size;
    const fd = fs.openSync(cr2Path, 'r');
    const hdr = Buffer.alloc(16);
    fs.readSync(fd, hdr, 0, 16, 0);
    fs.closeSync(fd);
    srcMagic = hdr.subarray(8, 12).toString('latin1');
  } catch (e) {
    t.note(`stat cr2 failed: ${String(e).slice(0, 200)}`);
  }
  t.assert(srcBytes > 1_000_000, `real CR2 fixture on disk (${srcBytes} bytes)`);
  t.assert(srcMagic === 'CR\x02\x00', `CR2 magic "CR 02 00" at offset 8 (got ${JSON.stringify(srcMagic)})`);
  t.note(`cr2 bytes=${srcBytes} magic=${JSON.stringify(srcMagic)}`);

  // (1) Open page, verify heading/controls
  await t.goto();
  await t.page.waitForTimeout(1000);
  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/CR2\s+to\s+PNG/i.test(heading || ''), `heading mentions CR2 to PNG: "${heading}"`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'file input present');
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`file accept: ${accept}`);
  t.assert(/cr2/i.test(accept || ''), `file input accepts .cr2 (${accept})`);

  // Primary button in DOM (accessible-name lookup can miss before hydration/upload)
  const convertBtn = await t.page.evaluate(() =>
    [...document.querySelectorAll('button')].filter((b) => /Convert CR2 to PNG/i.test(b.textContent || '')).length
  ).catch(() => 0);
  t.assert(convertBtn > 0, `primary "Convert CR2 to PNG" button present in DOM (count=${convertBtn})`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose CR2|drag.*files|CR2 \(.cr2\)/i.test(bodyText), 'upload instructions (Choose CR2 / .cr2) visible on page');
  t.note(`body snippet: ${bodyText.slice(0, 300).replace(/\s+/g, ' ')}`);

  // (2) Upload MY custom realistic input — absolute path to the real CR2 fixture
  await t.uploadFirst([cr2Path]);
  await t.page.waitForTimeout(1500);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  const shown = /canon-eos-20d\.cr2/i.test(afterUpload);
  t.note(`uploaded filename shown in UI: ${shown}; snippet: ${afterUpload.slice(0, 400).replace(/\s+/g, ' ')}`);
  t.assert(shown, 'UI shows uploaded canon-eos-20d.cr2 filename');

  // (3) Run conversion like a customer
  await t.clickButton(/Convert CR2 to PNG/i);

  // Poll generously for the real download link reflecting MY input (avoid waitSettled false-positive on placeholder)
  let hasDownloadLink = false;
  let lastErr = '';
  let lastStatus = '';
  const started = Date.now();
  const TIMEOUT = 180000;
  while (Date.now() - started < TIMEOUT) {
    lastErr = await t.errorText().catch(() => '');
    if (lastErr) break;
    const st = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const status = document.querySelector('[data-status], [role="status"]');
      return {
        out: out ? (out.textContent || '').trim().slice(0, 400) : '',
        status: status ? (status.textContent || '').trim().slice(0, 300) : '',
      };
    }).catch(() => ({ out: '', status: '' }));
    lastStatus = `${st.out} ${st.status}`.trim();
    hasDownloadLink = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') &&
        ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    if (hasDownloadLink && /ready|download|canon-eos-20d|\.png/i.test(lastStatus || '')) break;
    if (hasDownloadLink && Date.now() - started > 5000) break;
    await t.page.waitForTimeout(1000);
  }
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  t.note(`poll done after ${elapsed}s hasDownloadLink=${hasDownloadLink} err="${lastErr}" status="${lastStatus.slice(0, 300)}"`);
  t.assert(!lastErr, `no tool error after convert${lastErr ? `: ${lastErr}` : ''}`);
  t.assert(hasDownloadLink, 'download result link appeared after conversion');

  if (lastErr || !hasDownloadLink) {
    await t.screenshot().catch(() => {});
    return;
  }

  // (4) Capture download and verify PNG magic + non-empty
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink=${clicked}`);
  await t.page.waitForTimeout(1500);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'a download was captured');
  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 100000), `download(s) substantial (>100KB, demosaiced photo): ${saved.map((d) => d.bytes).join(',')} bytes`);
    t.assert(saved.some((d) => d.magic === 'png'), `download magic is png (got ${saved.map((d) => d.magic).join(',')})`);
    t.assert(saved.some((d) => /\.png$/i.test(d.name)), `download filename ends .png (${saved.map((d) => d.name).join(',')})`);
  }

  // Semantic verification: parse PNG IHDR dimensions from the downloaded bytes,
  // and decode it in-browser to prove it is a real, developed photo (not blank).
  if (saved.length && saved[0].bytes > 0) {
    const dir = path.join(process.cwd(), '.scratch', 'downloads', t.slug);
    let buf = Buffer.alloc(0);
    try { buf = fs.readFileSync(path.join(dir, saved[0].name)); }
    catch {
      const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.png$/i.test(f)) : [];
      buf = files.length ? fs.readFileSync(path.join(dir, files[0])) : Buffer.alloc(0);
      t.note(`fallback dl files: ${files.join(',')}`);
    }
    t.assert(buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47,
      `PNG signature 89 50 4E 47 present (${buf.length} bytes)`);
    // IHDR: width/height are big-endian uint32 at offsets 16 and 20
    const w = buf.length >= 24 ? buf.readUInt32BE(16) : 0;
    const h = buf.length >= 24 ? buf.readUInt32BE(20) : 0;
    t.note(`PNG IHDR dimensions: ${w}x${h}`);
    t.assert(w === 3522 && h === 2348, `output dimensions ${w}x${h} match expected Canon EOS 20D CR2 development 3522x2348`);

    // Decode in browser and check tonal variance (genuinely demosaiced, not a flat fill)
    const decoded = await t.page.evaluate(async (b64data) => {
      const bytes = Uint8Array.from(atob(b64data), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: 'image/png' });
      const bmp = await createImageBitmap(blob);
      // Downscale to 256 wide for a fast variance check while sampling real pixels
      const sw = 256, sh = Math.max(1, Math.round(256 * bmp.height / bmp.width));
      const c = document.createElement('canvas');
      c.width = sw; c.height = sh;
      const ctx = c.getContext('2d');
      ctx.drawImage(bmp, 0, 0, sw, sh);
      const data = ctx.getImageData(0, 0, sw, sh).data;
      let rMin = 255, rMax = 0, sum = 0, n = 0, nonBw = 0;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        if (r < rMin) rMin = r;
        if (r > rMax) rMax = r;
        sum += r; n++;
        if (!(r === g && g === b)) nonBw++;
      }
      return { w: bmp.width, h: bmp.height, rMin, rMax, mean: n ? Math.round(sum / n) : 0, nonGreyFrac: n ? nonBw / n : 0 };
    }, buf.toString('base64')).catch((e) => ({ error: String(e).slice(0, 300) }));
    t.note(`decoded PNG: ${JSON.stringify(decoded)}`);
    t.assert(decoded && decoded.w === 3522 && decoded.h === 2348, `browser decodes output as ${decoded?.w}x${decoded?.h} (expected 3522x2348)`);
    if (decoded && decoded.rMax !== undefined) {
      t.assert(decoded.rMax - decoded.rMin > 50, `real tonal range in red channel: min=${decoded.rMin} max=${decoded.rMax} (spread ${decoded.rMax - decoded.rMin}, not blank/flat)`);
      t.assert(decoded.nonGreyFrac > 0.3, `colour (non-grey) fraction ${(decoded.nonGreyFrac * 100).toFixed(0)}% > 30% — genuinely demosaiced photo`);
    }
  }

  await t.screenshot().catch(() => {});
}
