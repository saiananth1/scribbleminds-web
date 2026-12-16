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
    return (w != null && h != null) ? { w, h } : null;
  } catch { return null; }
}

async function pollForTiff(t, stem, timeoutMs = 90000) {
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
      const resultText = document.body ? document.body.innerText.slice(0, 8000) : '';
      return { dls, resultText };
    }).catch(() => null);
    if (last) {
      const hasOurTiff = last.dls.some((d) => new RegExp(stem + '\\.(tiff|tif)$', 'i').test(d.download) || new RegExp(stem, 'i').test(d.download));
      const hasAnyTiff = last.dls.some((d) => /\.(tiff|tif)\b/i.test(d.download) || /\.(tiff|tif)\b/i.test(d.aria));
      // Require our stem (not placeholder/sample) before accepting
      if (hasOurTiff) return { kind: 'output', state: last };
      if (hasAnyTiff && new RegExp(stem, 'i').test(last.resultText || '') ) return { kind: 'output', state: last };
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
  t.assert(/convert jpg to tiff/i.test(heading), `heading is Convert JPG to TIFF (got: ${heading})`);

  const controls = await t.page.evaluate(() => ({
    fileInputs: document.querySelectorAll('input[type="file"]').length,
    accept: document.querySelector('input[type="file"]')?.getAttribute('accept') || '',
    buttons: [...document.querySelectorAll('button')].map(b => (b.textContent||'').trim().slice(0,120)),
    hasWidth: !!document.querySelector('input[name="width"]'),
    hasHeight: !!document.querySelector('input[name="height"]'),
    widthVal: document.querySelector('input[name="width"]')?.value || '',
    heightVal: document.querySelector('input[name="height"]')?.value || '',
    bodyStart: document.body ? document.body.innerText.slice(0,2000) : '',
  })).catch(() => ({}));
  t.note(`controls=${JSON.stringify(controls).slice(0,1500)}`);
  t.assert(controls.fileInputs > 0, 'file input present');
  t.assert(/jpg|jpeg|jfif|jpe/i.test(controls.accept || '') || /\.jpg/i.test(controls.bodyStart || ''), `file input accepts JPG (accept=${controls.accept})`);
  t.assert((controls.buttons || []).some(b => /convert jpg to tiff/i.test(b)), `primary Convert JPG to TIFF button present (buttons=${JSON.stringify(controls.buttons)})`);
  t.assert(/choose jpg|source image|jpg \(/i.test(controls.bodyStart || ''), 'source upload instructions visible');

  // --- Generate MY OWN realistic JPEG (distinctive 360x240, custom text) ---
  const W = 360, H = 240;
  const b64 = await t.page.evaluate(async ([W, H]) => {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#6d28d9');
    grad.addColorStop(0.55, '#2563eb');
    grad.addColorStop(1, '#06b6d4');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.arc(W - 58, H - 52, 32, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(18, 142, 250, 58);
    ctx.fillStyle = '#111827'; ctx.font = '700 22px sans-serif';
    ctx.fillText('JPG-TIFF-QA-7741', 30, 178);
    ctx.fillStyle = '#fef08a'; ctx.font = '700 32px sans-serif';
    ctx.fillText('Custom 360x240', 18, 62);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 20px sans-serif';
    ctx.fillText('ScribbleCustomer', 18, 96);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.92));
    return await new Promise((res, rej) => {
      const rdr = new FileReader();
      rdr.onload = () => res(String(rdr.result).split(',')[1]);
      rdr.onerror = rej;
      rdr.readAsDataURL(blob);
    });
  }, [W, H]);
  const jpgBuf = Buffer.from(b64, 'base64');
  const jpgName = 'custom-jpg-to-tiff-qa-7741.jpg';
  const jpgPath = path.join(t.fixtures, jpgName);
  fs.writeFileSync(jpgPath, jpgBuf);
  t.note(`custom jpg bytes=${jpgBuf.length} path=${jpgPath} head=${[...jpgBuf.subarray(0,4)].join(',')}`);
  t.assert(jpgBuf.length > 2000 && jpgBuf[0] === 0xff && jpgBuf[1] === 0xd8, `generated genuine JPEG ${W}x${H} (${jpgBuf.length} bytes, FF D8 SOI)`);
  // JPEG SOF0 parse for dimensions sanity (marker scan)
  let jpgW = null, jpgH = null;
  try {
    let off = 2;
    while (off < jpgBuf.length - 9) {
      if (jpgBuf[off] !== 0xff) { off++; continue; }
      const marker = jpgBuf[off+1];
      if (marker === 0xc0 || marker === 0xc2) {
        jpgH = jpgBuf.readUInt16BE(off+5);
        jpgW = jpgBuf.readUInt16BE(off+7);
        break;
      }
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) { off += 2; continue; }
      const len = jpgBuf.readUInt16BE(off+2);
      off += 2 + len;
    }
  } catch {}
  t.note(`jpg SOF dims: ${jpgW}x${jpgH}`);
  t.assert(jpgW === W && jpgH === H, `custom JPEG SOF dimensions are ${W}x${H} (got ${jpgW}x${jpgH})`);

  // --- Upload OUR custom JPEG (real customer use case) ---
  await t.uploadFirst([jpgName]);
  // Poll until UI reflects MY file, not placeholder/sample
  let label = '';
  for (let i = 0; i < 40; i++) {
    label = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-file-label], [data-file-label]');
      const base = el ? (el.textContent || '') : '';
      return base + ' || ' + (document.body ? document.body.innerText.slice(0, 3000) : '');
    }).catch(() => '');
    if (/custom-jpg-to-tiff-qa-7741\.jpg/.test(label)) break;
    await t.page.waitForTimeout(300);
  }
  t.note(`after upload label snippet: ${label.slice(0, 600)}`);
  t.assert(/custom-jpg-to-tiff-qa-7741\.jpg/.test(label), 'UI shows uploaded custom-jpg-to-tiff-qa-7741.jpg filename');

  // If width/height controls exist on this build, leave them blank (=original size per audit);
  // if they have preset values, note them but do not resize - expected output stays 360x240.
  // No-op custom resize assertion needed; custom file itself is the custom action.
  const sizeFields = await t.page.evaluate(() => ({
    hasWidth: !!document.querySelector('input[name="width"]'),
    hasHeight: !!document.querySelector('input[name="height"]'),
    widthVal: document.querySelector('input[name="width"]')?.value || '',
    heightVal: document.querySelector('input[name="height"]')?.value || '',
  })).catch(() => ({}));
  t.note(`size fields after upload: ${JSON.stringify(sizeFields)}`);

  // --- Run like a customer ---
  await t.clickButton(/Convert JPG to TIFF/i);

  const poll = await pollForTiff(t, 'custom-jpg-to-tiff-qa-7741', 90000);
  t.note(`poll: ${poll.kind} error=${poll.error || ''} dls=${JSON.stringify(poll.state?.dls || [])}`);
  if (poll.kind === 'error') { t.assert(false, `jpg-to-tiff error: ${poll.error}`); return; }
  t.assert(poll.kind === 'output', 'conversion produced a .tiff download link reflecting MY custom input stem');
  if (poll.state) {
    t.assert(/custom-jpg-to-tiff-qa-7741/.test(poll.state.resultText || ''), 'result text mentions my custom filename');
  }
  if (poll.kind !== 'output') return;

  const clicked = await t.clickDownloadLink(/Download/i).catch(() => false);
  t.note(`clickDownloadLink=${clicked}`);
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(1200);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'a download was captured via clickDownloadLink+saveDownloads');
  const tiffDl = saved.find((d) => /\.(tiff|tif)$/i.test(d.name || '')) || saved[saved.length - 1];
  if (!tiffDl) { t.assert(false, 'no TIFF download found'); return; }
  t.assert(tiffDl.bytes > 1000, `download non-empty (${tiffDl.bytes} bytes, name=${tiffDl.name})`);
  t.assert(/\.(tiff|tif)$/i.test(tiffDl.name || ''), `download filename ends .tiff/.tif (got ${tiffDl.name})`);
  t.assert(/custom-jpg-to-tiff-qa-7741/i.test(tiffDl.name || ''), `download filename derived from custom input stem (got ${tiffDl.name})`);

  // --- Semantic verification: TIFF magic + IFD dimensions = custom source ---
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', t.slug, tiffDl.name);
  let buf;
  try { buf = fs.readFileSync(dlPath); }
  catch (e) { t.assert(false, `cannot read TIFF at ${dlPath}: ${String(e).slice(0,200)}`); return; }
  t.note(`tiff head: ${[...buf.subarray(0,4)].join(',')} (${buf.subarray(0,4).toString('latin1')}) bytes=${buf.length}`);
  t.assert(buf.length === tiffDl.bytes && buf.length > 1000, 'downloaded file readable and matches saved size');
  t.assert(isTiff(buf), 'download magic is TIFF (II*\\0 little-endian or MM\\0* big-endian)');
  t.assert(!(buf[0]===0xff && buf[1]===0xd8), 'download is not still JPEG');
  const dims = tiffDimensions(buf);
  t.note(`tiff dimensions: ${JSON.stringify(dims)}`);
  t.assert(!!dims, 'TIFF IFD dimensions parseable');
  if (dims) t.assert(dims.w === W && dims.h === H, `output TIFF at custom source dimensions ${W}x${H} (got ${dims.w}x${dims.h})`);
}
