import fs from 'node:fs';
import path from 'node:path';

function jpegDimensions(buf) {
  if (!buf || buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let off = 2;
  while (off + 9 < buf.length) {
    if (buf[off] !== 0xff) { off++; continue; }
    const marker = buf[off + 1];
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      return { w: buf.readUInt16BE(off + 7), h: buf.readUInt16BE(off + 5) };
    }
    if (marker === 0xd9 || marker === 0xda) break;
    if (off + 3 >= buf.length) break;
    const len = buf.readUInt16BE(off + 2);
    if (len < 2) break;
    off += 2 + len;
  }
  return null;
}

export default async function run(t) {
  // Real customer input: the genuine Canon EOS 20D CR2 fixture in the repo
  // (7.1 MB, 3522x2348 when developed). No CR2 fixture exists in .scratch/fixtures
  // and there is no converter that writes CR2, so use this real camera file —
  // do not fake CR2 bytes.
  const cr2Path = path.join(process.cwd(), 'tests', 'fixtures', 'image-tools', 'canon-eos-20d.cr2');
  let srcBytes = 0;
  let srcMagic = '';
  try {
    srcBytes = fs.statSync(cr2Path).size;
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
  t.assert(/CR2\s+to\s+JPG/i.test(heading || ''), `heading mentions CR2 to JPG: "${heading}"`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'file input present');
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`file accept: ${accept}`);
  t.assert(/cr2/i.test(accept || ''), `file input accepts .cr2 (${accept})`);

  const convertBtn = await t.page.evaluate(() =>
    [...document.querySelectorAll('button')].filter((b) => /Convert CR2 to JPG/i.test(b.textContent || '')).length
  ).catch(() => 0);
  t.assert(convertBtn > 0, `primary "Convert CR2 to JPG" button present in DOM (count=${convertBtn})`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose CR2|drag.*files|CR2 \(.cr2\)/i.test(bodyText), 'upload instructions (Choose CR2 / .cr2) visible on page');
  t.assert(/Width \(px\)|JPG quality/i.test(bodyText), 'width/height/quality options mentioned on page');
  t.note(`body snippet: ${bodyText.slice(0, 300).replace(/\s+/g, ' ')}`);

  // (2) Upload MY realistic input — absolute path to the real CR2 fixture
  await t.uploadFirst([cr2Path]);
  await t.page.waitForTimeout(1500);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  const shown = /canon-eos-20d\.cr2/i.test(afterUpload);
  t.note(`uploaded filename shown in UI: ${shown}; snippet: ${afterUpload.slice(0, 500).replace(/\s+/g, ' ')}`);
  t.assert(shown, 'UI shows uploaded canon-eos-20d.cr2 filename');

  // Custom customer settings (not defaults): resize to fit 1200x800, JPG quality 85 (default 92)
  // 3522x2348 scaled to width 1200 -> height round(2348*1200/3522)=800 exactly.
  try {
    await t.fill('width', '1200');
    await t.fill('height', '800');
    await t.fill('quality', '85');
    const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
    const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
    const qVal = await t.page.locator('input[name="quality"]').first().inputValue().catch(() => '');
    t.note(`custom fields width=${wVal} height=${hVal} quality=${qVal}`);
    t.assert(wVal === '1200' && hVal === '800' && qVal === '85',
      `custom options entered width=1200 height=800 quality=85 (got width=${wVal} height=${hVal} quality=${qVal})`);
  } catch (e) {
    t.note(`custom fill failed: ${String(e).slice(0, 300)}`);
    t.assert(false, `custom width/height/quality fill failed: ${String(e).slice(0, 200)}`);
  }

  // (3) Run conversion the way a customer would
  await t.clickButton(/Convert CR2 to JPG/i);

  // Poll generously for the real download link reflecting MY input (avoid waitSettled false-positive)
  let hasDownloadLink = false;
  let lastErr = '';
  let lastStatus = '';
  const started = Date.now();
  const TIMEOUT = 180000;
  while (Date.now() - started < TIMEOUT) {
    lastErr = await t.errorText().catch(() => '');
    if (lastErr) break;
    const st = await t.page.evaluate(() => {
      const status = document.querySelector('[data-status], [role="status"]');
      return status ? (status.textContent || '').trim().slice(0, 300) : '';
    }).catch(() => '');
    lastStatus = st;
    hasDownloadLink = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') &&
        ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    if (hasDownloadLink && Date.now() - started > 4000) break;
    await t.page.waitForTimeout(1000);
  }
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  t.note(`poll done after ${elapsed}s hasDownloadLink=${hasDownloadLink} err="${lastErr}" status="${lastStatus.slice(0, 300)}" downloads=${t.downloads.length}`);
  t.assert(!lastErr, `no tool error after convert${lastErr ? `: ${lastErr}` : ''}`);
  t.assert(hasDownloadLink, 'download result link appeared after conversion');

  if (lastErr || !hasDownloadLink) {
    await t.screenshot().catch(() => {});
    return;
  }

  // (4) Capture download and verify JPEG magic + filename + custom dimensions
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink=${clicked}`);
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(1500);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'a download was captured');
  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 10000), `download(s) substantial (>10KB, demosaiced JPG): ${saved.map((d) => d.bytes).join(',')} bytes`);
    t.assert(saved.some((d) => d.magic === 'jpeg'), `download magic is jpeg (got ${saved.map((d) => d.magic).join(',')})`);
    t.assert(saved.some((d) => /\.jpe?g$/i.test(d.name)), `download filename ends .jpg/.jpeg (${saved.map((d) => d.name).join(',')})`);
    t.assert(saved.some((d) => /canon-eos-20d/i.test(d.name)), `download derived from uploaded CR2 name (${saved.map((d) => d.name).join(',')})`);
  }

  if (saved.length && saved[0].bytes > 0) {
    const dir = path.join(process.cwd(), '.scratch', 'downloads', t.slug);
    let buf = Buffer.alloc(0);
    let usedName = saved[0].name;
    try { buf = fs.readFileSync(path.join(dir, saved[0].name)); }
    catch {
      const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.jpe?g$/i.test(f)) : [];
      if (files.length) { usedName = files[0]; buf = fs.readFileSync(path.join(dir, files[0])); }
      t.note(`fallback dl files: ${files.join(',')}`);
    }
    t.assert(buf.length > 2 && buf[0] === 0xff && buf[1] === 0xd8, `JPEG SOI magic FF D8 present in ${usedName} (${buf.length} bytes)`);
    const dims = jpegDimensions(buf);
    t.note(`JPEG SOF dimensions: ${JSON.stringify(dims)}`);
    t.assert(!!dims, 'JPEG SOF dimensions parseable');
    if (dims) {
      t.assert(dims.w === 1200 && dims.h === 800,
        `output dimensions ${dims.w}x${dims.h} match custom resize 1200x800 (not default 3522x2348)`);
    }

    // Decode in browser and check tonal/colour variance — genuinely demosaiced photo, not blank
    const decoded = await t.page.evaluate(async (b64data) => {
      const bytes = Uint8Array.from(atob(b64data), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: 'image/jpeg' });
      const bmp = await createImageBitmap(blob);
      const c = document.createElement('canvas');
      c.width = bmp.width; c.height = bmp.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(bmp, 0, 0);
      const data = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
      let rMin = 255, rMax = 0, gMin = 255, gMax = 0, sum = 0, n = 0, nonBw = 0;
      for (let i = 0; i < data.length; i += 16) { // sample every 4th pixel
        const r = data[i], g = data[i + 1], b = data[i + 2];
        if (r < rMin) rMin = r; if (r > rMax) rMax = r;
        if (g < gMin) gMin = g; if (g > gMax) gMax = g;
        sum += r; n++;
        if (!(r === g && g === b)) nonBw++;
      }
      return { w: bmp.width, h: bmp.height, rMin, rMax, gMin, gMax, mean: n ? Math.round(sum / n) : 0, nonGreyFrac: n ? nonBw / n : 0 };
    }, buf.toString('base64')).catch((e) => ({ error: String(e).slice(0, 300) }));
    t.note(`decoded JPEG: ${JSON.stringify(decoded)}`);
    t.assert(decoded && decoded.w === 1200 && decoded.h === 800, `browser decodes output as ${decoded?.w}x${decoded?.h} (expected custom 1200x800)`);
    if (decoded && decoded.rMax !== undefined) {
      t.assert(decoded.rMax - decoded.rMin > 50, `real tonal range in red channel: min=${decoded.rMin} max=${decoded.rMax} (spread ${decoded.rMax - decoded.rMin}, not blank/flat)`);
      t.assert(decoded.nonGreyFrac > 0.3, `colour (non-grey) fraction ${(decoded.nonGreyFrac * 100).toFixed(0)}% > 30% — genuinely demosaiced photo`);
    }
  }

  await t.screenshot().catch(() => {});
}
