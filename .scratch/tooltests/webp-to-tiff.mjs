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
function isWebp(buf) {
  return buf && buf.length >= 12 && buf.subarray(0,4).toString() === 'RIFF' && buf.subarray(8,12).toString() === 'WEBP';
}
function webpDimensions(buf) {
  // VP8X at 12: width-1 LE24 at 24, height-1 at 27; fallback null (lossy VP8 parse skipped)
  try {
    if (!isWebp(buf)) return null;
    const chunk = buf.subarray(12,16).toString();
    if (chunk === 'VP8X' && buf.length >= 30) {
      return { w: 1 + buf.readUIntLE(24,3), h: 1 + buf.readUIntLE(27,3), chunk };
    }
    return { chunk };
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
  t.assert(/convert webp to tiff/i.test(heading), `heading is Convert WebP to TIFF (got: ${heading})`);

  const controls = await t.page.evaluate(() => ({
    fileInputs: document.querySelectorAll('input[type="file"]').length,
    accept: document.querySelector('input[type="file"]')?.getAttribute('accept') || '',
    buttons: [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim().slice(0, 120)),
    runText: document.querySelector('[data-run]')?.textContent?.trim() || [...document.querySelectorAll('button')].map(b=>(b.textContent||'').trim()).find(x=>/convert webp to tiff/i.test(x)) || '',
    bodyStart: document.body ? document.body.innerText.slice(0, 2500) : '',
  })).catch(() => ({}));
  t.note(`controls=${JSON.stringify(controls).slice(0, 1500)}`);
  t.assert(controls.fileInputs > 0, 'WebP file picker present');
  t.assert(/webp/i.test(controls.accept || '') || /webp/i.test(controls.bodyStart || ''), `file input/page accepts WebP (accept=${controls.accept})`);
  t.assert(/convert webp to tiff/i.test(controls.runText || '') || (controls.buttons || []).some((b) => /convert webp to tiff/i.test(b)), `primary Convert WebP to TIFF button present (run=${controls.runText}, buttons=${JSON.stringify(controls.buttons)})`);

  // --- Generate MY OWN realistic WebP (distinctive 260x180, custom text) ---
  const W = 260, H = 180;
  const b64 = await t.page.evaluate(async ([W, H]) => {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#9333ea');
    grad.addColorStop(0.55, '#db2777');
    grad.addColorStop(1, '#f97316');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.arc(W - 42, H - 40, 24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(14, 108, 220, 42);
    ctx.fillStyle = '#111827'; ctx.font = '700 18px sans-serif';
    ctx.fillText('WEBP-TIFF-QA-260x180', 24, 135);
    ctx.fillStyle = '#fef08a'; ctx.font = '700 26px sans-serif';
    ctx.fillText('Custom WebP', 14, 48);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 18px sans-serif';
    ctx.fillText('ScribbleCustomer', 14, 76);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.92));
    if (!blob) return '';
    return await new Promise((res, rej) => {
      const rdr = new FileReader();
      rdr.onload = () => res(String(rdr.result).split(',')[1]);
      rdr.onerror = rej;
      rdr.readAsDataURL(blob);
    });
  }, [W, H]);
  t.note(`generated webp b64 length=${(b64||'').length}`);
  t.assert(!!b64 && b64.length > 200, 'browser encoded a genuine WebP via canvas.toBlob(image/webp)');
  const webpBuf = Buffer.from(b64 || '', 'base64');
  const webpName = 'custom-webp-to-tiff-qa-260x180.webp';
  const webpPath = path.join(t.fixtures, webpName);
  fs.writeFileSync(webpPath, webpBuf);
  t.note(`custom webp bytes=${webpBuf.length} path=${webpPath} head=${webpBuf.subarray(0,12).toString('latin1')} dims=${JSON.stringify(webpDimensions(webpBuf))}`);
  t.assert(isWebp(webpBuf), `generated genuine WebP RIFF/WEBP (${webpBuf.length} bytes)`);

  // --- Upload OUR custom WebP (real customer use case, not Try sample) ---
  await t.uploadFirst([webpName]);
  let label = '';
  for (let i = 0; i < 40; i++) {
    label = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-file-label], [data-file-label]');
      const base = el ? (el.textContent || '') : '';
      return base + ' || ' + (document.body ? document.body.innerText.slice(0, 3000) : '');
    }).catch(() => '');
    if (/custom-webp-to-tiff-qa-260x180\.webp/.test(label)) break;
    await t.page.waitForTimeout(300);
  }
  t.note(`after upload label snippet: ${label.slice(0, 700)}`);
  t.assert(/custom-webp-to-tiff-qa-260x180\.webp/.test(label), 'UI shows uploaded custom-webp-to-tiff-qa-260x180.webp filename');

  // Custom resize action IF width/height fields exist; otherwise keep original dims
  let expectedW = W, expectedH = H;
  const sizeFields = await t.page.evaluate(() => ({
    hasWidth: !!document.querySelector('input[name="width"]'),
    hasHeight: !!document.querySelector('input[name="height"]'),
    widthVal: document.querySelector('input[name="width"]')?.value || '',
    heightVal: document.querySelector('input[name="height"]')?.value || '',
  })).catch(() => ({}));
  t.note(`size fields after upload: ${JSON.stringify(sizeFields)}`);
  if (sizeFields.hasWidth && sizeFields.hasHeight) {
    expectedW = 130; expectedH = 90;
    await t.fill('width', '130');
    await t.fill('height', '90');
    const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
    const hVal = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
    t.assert(wVal === '130' && hVal === '90', `custom resize entered (width=${wVal}, height=${hVal})`);
  } else {
    t.note('no width/height resize fields — expecting original 260x180 output');
  }

  // --- Run like a customer ---
  await t.clickButton(/Convert WebP to TIFF/i);

  const poll = await pollForCustomTiff(t, 'custom-webp-to-tiff-qa-260x180', 90000);
  t.note(`poll: ${poll.kind} error=${poll.error || ''} dls=${JSON.stringify(poll.state?.dls || [])} output=${(poll.state?.outputText || '').slice(0, 300)}`);
  if (poll.kind === 'error') { t.assert(false, `webp-to-tiff error: ${poll.error}`); return; }
  t.assert(poll.kind === 'output', 'conversion produced a .tiff result reflecting MY custom input stem');
  if (poll.state) {
    t.assert(/custom-webp-to-tiff-qa-260x180/.test(poll.state.resultText || poll.state.outputText || ''), 'result text mentions my custom filename');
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
  t.assert(/custom-webp-to-tiff-qa-260x180/i.test(tiffDl.name || ''), `download filename derived from custom input stem (got ${tiffDl.name})`);

  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', t.slug, tiffDl.name);
  let buf;
  try { buf = fs.readFileSync(dlPath); }
  catch (e) { t.assert(false, `cannot read TIFF at ${dlPath}: ${String(e).slice(0, 200)}`); return; }
  t.note(`tiff head: ${[...buf.subarray(0, 4)].join(',')} bytes=${buf.length}`);
  t.assert(buf.length === tiffDl.bytes && buf.length > 500, 'downloaded file readable and matches saved size');
  t.assert(isTiff(buf), 'download magic is TIFF (II*\\0 little-endian or MM\\0* big-endian)');
  t.assert(!isWebp(buf), 'download is not still WebP');
  const dims = tiffDimensions(buf);
  t.note(`tiff dimensions: ${JSON.stringify(dims)} expected ${expectedW}x${expectedH}`);
  t.assert(!!dims, 'TIFF IFD dimensions parseable');
  if (dims) t.assert(dims.w === expectedW && dims.h === expectedH, `output TIFF at expected dimensions ${expectedW}x${expectedH} (got ${dims.w}x${dims.h})`);
}
