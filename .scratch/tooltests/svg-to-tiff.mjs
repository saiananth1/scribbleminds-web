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
      const tag = u16(e); const type = u16(e + 2); const cnt = u32(e + 4);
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

async function pollForCustomTiff(t, stem, timeoutMs = 90000) {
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
        href: (a.getAttribute('href') || '').slice(0, 60),
      })).filter((d) => /download/i.test(d.text) || d.download || /download/i.test(d.aria));
      const buttons = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim().slice(0, 120));
      return {
        dls, buttons,
        resultText: document.body ? document.body.innerText.slice(0, 8000) : '',
        outputText: (document.querySelector('[data-wb-output]')?.textContent || '').trim(),
      };
    }).catch(() => null);
    if (last) {
      const stemRe = new RegExp(stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const hasOurLink = last.dls.some((d) => stemRe.test(d.download) || stemRe.test(d.aria));
      const hasOurResultText = stemRe.test(last.resultText || '') && /\.tiff/i.test(last.resultText || '');
      if (hasOurLink || (hasOurResultText && last.dls.some((d) => /\.(tiff|tif)$/i.test(d.download || '')))) {
        return { kind: 'output', state: last };
      }
      if (hasOurResultText && /download/i.test(last.resultText || '')) {
        return { kind: 'output', state: last };
      }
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
  t.assert(/convert svg to tiff/i.test(heading), `heading is Convert SVG to TIFF (got: ${heading})`);

  const controls = await t.page.evaluate(() => ({
    fileInputs: document.querySelectorAll('input[type="file"]').length,
    accept: document.querySelector('input[type="file"]')?.getAttribute('accept') || '',
    buttons: [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim().slice(0, 120)),
    hasWidth: !!document.querySelector('input[name="width"]'),
    hasHeight: !!document.querySelector('input[name="height"]'),
    bodyStart: document.body ? document.body.innerText.slice(0, 2500) : '',
  })).catch(() => ({}));
  t.note(`controls=${JSON.stringify(controls).slice(0, 1500)}`);
  t.assert(controls.fileInputs > 0, 'SVG file picker present');
  t.assert(/svg/i.test(controls.accept || '') || /\.svg/i.test(controls.bodyStart || ''), `file input accepts SVG (accept=${controls.accept})`);
  t.assert((controls.buttons || []).some((b) => /convert svg to tiff/i.test(b)), `primary Convert SVG to TIFF button present (buttons=${JSON.stringify(controls.buttons)})`);
  t.assert(/choose svg|choose.*file|drag.*svg|svg \(/i.test(controls.bodyStart || ''), 'source upload instructions visible');

  // --- MY OWN realistic SVG 320x200 ---
  const stem = 'custom-svg-to-tiff-qa7741';
  const svgName = `${stem}.svg`;
  const svgPath = path.join(t.fixtures, svgName);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c3aed"/><stop offset="1" stop-color="#0284c7"/></linearGradient></defs><rect width="320" height="200" fill="url(#g)"/><rect x="0" y="166" width="320" height="34" fill="#111827"/><text x="20" y="92" font-family="sans-serif" font-size="32" font-weight="700" fill="#ffffff">SVG TIFF 7741</text><circle cx="276" cy="48" r="24" fill="#f59e0b"/></svg>`;
  fs.writeFileSync(svgPath, svg);
  const svgBuf = fs.readFileSync(svgPath);
  const svgText = svgBuf.toString();
  t.assert(svgText.includes('width="320"') && svgText.includes('height="200"') && svgText.includes('SVG TIFF 7741'), `custom SVG written 320x200 with QA text bytes=${svgBuf.length}`);
  t.assert(/<svg[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(svgText), 'custom SVG has xmlns and is self-contained');
  t.note(`wrote custom SVG ${svgPath} bytes=${svgBuf.length}`);

  await t.uploadFirst([svgPath]);
  await t.page.waitForTimeout(1000);
  let label = '';
  for (let i = 0; i < 40; i++) {
    label = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-file-label], [data-file-label]');
      const base = el ? (el.textContent || '') : '';
      const inp = document.querySelector('input[type="file"]');
      const fn = inp && inp.files && inp.files[0] ? inp.files[0].name : '';
      return fn + ' || ' + base + ' || ' + (document.body ? document.body.innerText.slice(0, 3000) : '');
    }).catch(() => '');
    if (new RegExp(svgName.replace('.', '\\.')).test(label)) break;
    await t.page.waitForTimeout(300);
  }
  t.note(`after upload snippet: ${label.slice(0, 600)}`);
  t.assert(label.includes(svgName), `UI shows uploaded ${svgName} filename`);

  // Custom action: resize to 160x100 if fields exist (proves custom param, not just sample)
  let expectedW = 320, expectedH = 200;
  const sizeFields = await t.page.evaluate(() => ({
    hasWidth: !!document.querySelector('input[name="width"]'),
    hasHeight: !!document.querySelector('input[name="height"]'),
    widthVal: document.querySelector('input[name="width"]')?.value || '',
    heightVal: document.querySelector('input[name="height"]')?.value || '',
  })).catch(() => ({}));
  t.note(`size fields after upload: ${JSON.stringify(sizeFields)}`);
  t.assert(sizeFields.hasWidth && sizeFields.hasHeight, 'width and height fields present');
  if (sizeFields.hasWidth && sizeFields.hasHeight) {
    await t.fill('width', '160');
    await t.fill('height', '100');
    await t.page.waitForTimeout(300);
    const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
    const hVal = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
    t.assert(wVal === '160' && hVal === '100', `custom resize entered (width=${wVal}, height=${hVal})`);
    if (wVal === '160' && hVal === '100') { expectedW = 160; expectedH = 100; }
  }

  const convertCount = await t.page.getByRole('button', { name: /convert svg to tiff/i }).count();
  t.assert(convertCount > 0, `Convert SVG to TIFF button present after upload (count=${convertCount})`);

  await t.clickButton(/convert svg to tiff/i);
  t.note('clicked Convert SVG to TIFF');

  const poll = await pollForCustomTiff(t, stem, 90000);
  t.note(`poll: ${poll.kind} error=${poll.error || ''} dls=${JSON.stringify(poll.state?.dls || [])} output=${(poll.state?.outputText || '').slice(0, 300)}`);
  if (poll.kind === 'error') { t.assert(false, `svg-to-tiff error: ${poll.error}`); return; }
  t.assert(poll.kind === 'output', 'conversion produced a .tiff result reflecting MY custom input stem');
  if (poll.state) {
    t.assert(new RegExp(stem, 'i').test(poll.state.resultText || poll.state.outputText || ''), 'result text mentions my custom filename');
  }
  if (poll.kind !== 'output') return;

  let clicked = await t.clickDownloadLink(/Download/i).catch(() => false);
  t.note(`clickDownloadLink=${clicked}`);
  if (!clicked) {
    const btn = t.page.getByRole('button', { name: /download/i }).first();
    if (await btn.count()) { await btn.click().catch(() => {}); clicked = true; t.note('clicked Download button fallback'); }
  }
  t.assert(clicked, 'download link/button clicked');
  await t.page.waitForTimeout(1200);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'a download was captured via clickDownloadLink+saveDownloads');
  const tiffDl = saved.find((d) => /\.(tiff|tif)$/i.test(d.name || '')) || saved[saved.length - 1];
  if (!tiffDl) { t.assert(false, 'no TIFF download found'); return; }
  t.assert(tiffDl.bytes > 500, `download non-empty (${tiffDl.bytes} bytes, name=${tiffDl.name})`);
  t.assert(/\.(tiff|tif)$/i.test(tiffDl.name || ''), `download filename ends .tiff/.tif (got ${tiffDl.name})`);
  t.assert(new RegExp(stem, 'i').test(tiffDl.name || ''), `download filename derived from custom input stem (got ${tiffDl.name})`);

  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', t.slug, tiffDl.name);
  let buf;
  try { buf = fs.readFileSync(dlPath); }
  catch (e) { t.assert(false, `cannot read TIFF at ${dlPath}: ${String(e).slice(0, 200)}`); return; }
  t.note(`tiff head: ${[...buf.subarray(0, 4)].join(',')} bytes=${buf.length}`);
  t.assert(buf.length === tiffDl.bytes && buf.length > 500, 'downloaded file readable and matches saved size');
  t.assert(isTiff(buf), 'download magic is TIFF (II* little-endian or MM big-endian)');
  t.assert(!(buf.subarray(0, 4).toString() === '<svg'), 'download is not still SVG text');
  const dims = tiffDimensions(buf);
  t.note(`tiff dimensions: ${JSON.stringify(dims)} expected ${expectedW}x${expectedH}`);
  t.assert(!!dims, 'TIFF IFD dimensions parseable');
  if (dims) t.assert(dims.w === expectedW && dims.h === expectedH, `output TIFF at expected dimensions ${expectedW}x${expectedH} (got ${dims.w}x${dims.h})`);
}
