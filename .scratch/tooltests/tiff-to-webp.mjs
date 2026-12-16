import fs from 'node:fs';
import path from 'node:path';

function tiffDimensions(buf) {
  const le = buf[0] === 0x49;
  const u16 = (o) => le ? buf.readUInt16LE(o) : buf.readUInt16BE(o);
  const u32 = (o) => le ? buf.readUInt32LE(o) : buf.readUInt32BE(o);
  const off = u32(4); const n = u16(off);
  let w = null, h = null;
  for (let i = 0; i < n; i++) {
    const e = off + 2 + i * 12;
    const tag = u16(e), type = u16(e + 2), cnt = u32(e + 4);
    let val = null;
    if (cnt >= 1) val = type === 3 ? u16(e + 8) : type === 4 ? u32(e + 8) : buf[e + 8];
    if (tag === 256) w = val;
    if (tag === 257) h = val;
  }
  return { w, h };
}

async function pollForDownload(t, stem, timeoutMs = 90000) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < timeoutMs) {
    const err = await t.errorText().catch(() => '');
    if (err) return { kind: 'error', error: err, state: last };
    last = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      const dls = anchors.map((a) => ({
        download: a.getAttribute('download') || '',
        aria: a.getAttribute('aria-label') || '',
        text: (a.textContent || '').trim().slice(0, 200),
        href: (a.getAttribute('href') || '').slice(0, 40),
      })).filter((d) => /download/i.test(d.text) || d.download || d.aria);
      return { dls, body: document.body ? document.body.innerText.slice(0, 8000) : '' };
    }).catch(() => null);
    if (last) {
      const hasOur = last.dls.some((d) => new RegExp(stem + '\\.webp$', 'i').test(d.download));
      if (hasOur) return { kind: 'output', state: last };
    }
    await t.page.waitForTimeout(500);
  }
  return { kind: 'timeout', state: last };
}

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);
  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/convert tiff to webp/i.test(heading), `heading is Convert TIFF to WebP (got: ${heading})`);

  const controls = await t.page.evaluate(() => ({
    fileInputs: document.querySelectorAll('input[type="file"]').length,
    accept: document.querySelector('input[type="file"]')?.getAttribute('accept') || '',
    buttons: [...document.querySelectorAll('button')].map(b => (b.textContent || '').trim().slice(0, 120)),
    hasWidth: !!document.querySelector('input[name="width"]'),
    hasHeight: !!document.querySelector('input[name="height"]'),
    hasQuality: !!document.querySelector('input[name="quality"]'),
    bodyStart: document.body ? document.body.innerText.slice(0, 2500) : '',
  })).catch(() => ({}));
  t.note(`controls=${JSON.stringify(controls).slice(0, 1500)}`);
  t.assert(controls.fileInputs > 0, 'TIFF file picker present');
  t.assert(/tiff|tif/i.test(controls.accept || '') || /tiff/i.test(controls.bodyStart || ''), `file input accepts TIFF (accept=${controls.accept})`);
  t.assert((controls.buttons || []).some(b => /convert tiff to webp/i.test(b)), `primary "Convert TIFF to WebP" button present (buttons=${JSON.stringify(controls.buttons)})`);
  t.assert(controls.hasWidth && controls.hasHeight && controls.hasQuality, `width/height/quality fields present (w=${controls.hasWidth} h=${controls.hasHeight} q=${controls.hasQuality})`);

  // PRIMARY real use case with OWN input: real RGBA TIFF fixture (48x24, red left / transparent right)
  const srcPath = path.join(process.cwd(), 'tests', 'fixtures', 'image-tools', 'rgba.tiff');
  const customName = 'customer-tiff-to-webp-qa7741.tiff';
  const customStem = 'customer-tiff-to-webp-qa7741';
  const customPath = path.join(t.fixtures, customName);
  fs.copyFileSync(srcPath, customPath);
  const srcBuf = fs.readFileSync(customPath);
  const isII = srcBuf[0] === 0x49 && srcBuf[1] === 0x49 && srcBuf[2] === 0x2a && srcBuf[3] === 0x00;
  const isMM = srcBuf[0] === 0x4d && srcBuf[1] === 0x4d && srcBuf[2] === 0x00 && srcBuf[3] === 0x2a;
  t.assert(isII || isMM, `custom input is a genuine TIFF (magic ${[...srcBuf.subarray(0,4)].join(',')}, ${srcBuf.length} bytes)`);
  let srcDims = null;
  try { srcDims = tiffDimensions(srcBuf); } catch (e) { t.note(`tiff parse err ${e}`); }
  t.note(`source TIFF dims: ${JSON.stringify(srcDims)}`);
  t.assert(srcDims && srcDims.w === 48 && srcDims.h === 24, `source TIFF is 48x24 (got ${srcDims?.w}x${srcDims?.h})`);

  await t.uploadFirst([customName]);
  let label = '';
  for (let i = 0; i < 40; i++) {
    label = await t.page.evaluate(() => (document.body ? document.body.innerText.slice(0, 4000) : '')).catch(() => '');
    if (new RegExp(customName.replace(/\./g, '\\.')).test(label)) break;
    await t.page.waitForTimeout(300);
  }
  t.note(`after upload mentions custom file: ${label.includes(customName)}`);
  t.assert(label.includes(customName), 'UI shows uploaded customer-tiff-to-webp-qa7741.tiff filename');

  // Custom action beyond upload: resize to 24x12, quality 80
  await t.fill('width', '24');
  await t.fill('height', '12');
  await t.fill('quality', '80');
  const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
  const qVal = await t.page.locator('input[name="quality"]').inputValue().catch(() => '');
  t.assert(wVal === '24' && hVal === '12' && qVal === '80', `custom resize/quality entered (w=${wVal} h=${hVal} q=${qVal})`);

  // Run like a customer, wait for primary enabled if needed
  try {
    const btn = t.page.getByRole('button', { name: /Convert TIFF to WebP/i }).first();
    for (let i = 0; i < 20; i++) { if (await btn.isEnabled().catch(() => false)) break; await t.page.waitForTimeout(400); }
  } catch {}
  await t.clickButton(/Convert TIFF to WebP/i);
  const poll = await pollForDownload(t, customStem, 90000);
  t.note(`poll: ${poll.kind} error=${poll.error || ''} dls=${JSON.stringify(poll.state?.dls || [])}`);
  if (poll.kind === 'error') { t.assert(false, `tiff-to-webp error: ${poll.error}`); return; }
  t.assert(poll.kind === 'output', 'conversion produced a .webp download link reflecting MY custom input stem');
  if (poll.state) t.assert(poll.state.body.includes(customStem) || poll.state.body.includes(customName), 'result text mentions my custom filename');
  if (poll.kind !== 'output') return;

  const clicked = await t.clickDownloadLink(/Download/i).catch(() => false);
  t.note(`clickDownloadLink=${clicked}`);
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  const dl = saved.find((d) => /\.webp$/i.test(d.name || '')) || saved[saved.length - 1];
  if (!dl) { t.assert(false, 'no WebP download found'); return; }
  t.assert(dl.bytes > 100, `download non-empty (${dl.bytes} bytes, name=${dl.name})`);
  t.assert(/\.webp$/i.test(dl.name || ''), `download filename ends .webp (got ${dl.name})`);
  t.assert(dl.name.includes(customStem), `download filename derived from custom input stem (got ${dl.name})`);
  t.assert(dl.magic === 'webp', `download magic is webp/RIFF (got ${dl.magic})`);

  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', t.slug, dl.name);
  let buf;
  try { buf = fs.readFileSync(dlPath); } catch (e) { t.assert(false, `cannot read download ${dlPath}: ${String(e).slice(0,200)}`); return; }
  t.assert(buf.subarray(0,4).toString() === 'RIFF' && buf.subarray(8,12).toString() === 'WEBP', `download header RIFF/WEBP (got ${buf.subarray(0,4).toString()}/${buf.subarray(8,12).toString()})`);

  // Semantic decode in browser: custom 24x12, left red pixel, right transparent (WebP keeps alpha)
  const pixels = await t.page.evaluate(async (data) => {
    const blob = new Blob([new Uint8Array(data)], { type: 'image/webp' });
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext('2d'); ctx.drawImage(bmp, 0, 0);
    const px = (x, y) => [...ctx.getImageData(x, y, 1, 1).data];
    return { w: bmp.width, h: bmp.height, left: px(3, 3), right: px(20, 3) };
  }, [...buf]).catch((e) => ({ error: String(e).slice(0, 200) }));
  t.note(`decoded pixels: ${JSON.stringify(pixels)}`);
  t.assert(pixels && pixels.w === 24 && pixels.h === 12, `decoded WebP bitmap is custom 24x12 (got ${pixels?.w}x${pixels?.h})`);
  if (pixels && pixels.left && pixels.right) {
    t.assert(pixels.left[0] > pixels.left[1] + 55 && pixels.left[0] > pixels.left[2] + 55 && pixels.left[3] > 200, `left pixel is opaque red-dominant (got ${pixels.left})`);
    t.assert(pixels.right[3] < 50, `right transparent-source pixel keeps transparency in WebP (alpha=${pixels.right[3]}, rgba=${pixels.right})`);
  }
}
