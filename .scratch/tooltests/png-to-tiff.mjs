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
function pngDimensions(buf) {
  if (!buf || buf.length < 24 || buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) return null;
  // IHDR width/height are big-endian uint32 at offsets 16 and 20
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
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
        dls,
        buttons,
        resultText: document.body ? document.body.innerText.slice(0, 8000) : '',
        outputText: (document.querySelector('[data-wb-output]')?.textContent || '').trim(),
      };
    }).catch(() => null);
    if (last) {
      const stemRe = new RegExp(stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const hasOurLink = last.dls.some((d) => stemRe.test(d.download) || stemRe.test(d.aria));
      const hasOurResultText = stemRe.test(last.resultText || '') && /\.tiff/i.test(last.resultText || '');
      // Require OUR stem (not placeholder/sample) before accepting
      if (hasOurLink || (hasOurResultText && last.dls.some((d) => /\.(tiff|tif)$/i.test(d.download || '')))) {
        return { kind: 'output', state: last };
      }
      if (hasOurResultText && /download/i.test(last.resultText || '')) {
        // Button-style download (Download image) — output text already reflects our file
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
  t.assert(/convert png to tiff/i.test(heading), `heading is Convert PNG to TIFF (got: ${heading})`);

  const controls = await t.page.evaluate(() => ({
    fileInputs: document.querySelectorAll('input[type="file"]').length,
    accept: document.querySelector('input[type="file"]')?.getAttribute('accept') || '',
    buttons: [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim().slice(0, 120)),
    runText: document.querySelector('[data-run]')?.textContent?.trim() || [...document.querySelectorAll('button')].map(b=>(b.textContent||'').trim()).find(x=>/convert png to tiff/i.test(x)) || '',
    bodyStart: document.body ? document.body.innerText.slice(0, 2500) : '',
  })).catch(() => ({}));
  t.note(`controls=${JSON.stringify(controls).slice(0, 1500)}`);
  t.assert(controls.fileInputs > 0, 'PNG file picker present');
  t.assert(/png/i.test(controls.accept || '') || /\.png/i.test(controls.bodyStart || ''), `file input accepts PNG (accept=${controls.accept})`);
  t.assert(/convert png to tiff/i.test(controls.runText || '') || (controls.buttons || []).some((b) => /convert png to tiff/i.test(b)), `primary Convert PNG to TIFF button present (run=${controls.runText}, buttons=${JSON.stringify(controls.buttons)})`);
  t.assert(/choose png|drag.*png|png \(/i.test(controls.bodyStart || ''), 'source upload instructions visible');

  // --- Generate MY OWN realistic PNG (distinctive 360x240, custom text) ---
  const W = 360, H = 240;
  const b64 = await t.page.evaluate(async ([W, H]) => {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#9333ea');
    grad.addColorStop(0.55, '#0284c7');
    grad.addColorStop(1, '#0ea5e9');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.arc(W - 58, H - 52, 32, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(18, 142, 270, 58);
    ctx.fillStyle = '#111827'; ctx.font = '700 22px sans-serif';
    ctx.fillText('PNG-TIFF-QA-7741', 30, 178);
    ctx.fillStyle = '#fef08a'; ctx.font = '700 32px sans-serif';
    ctx.fillText('Custom 360x240', 18, 62);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 20px sans-serif';
    ctx.fillText('ScribbleCustomer', 18, 96);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    return await new Promise((res, rej) => {
      const rdr = new FileReader();
      rdr.onload = () => res(String(rdr.result).split(',')[1]);
      rdr.onerror = rej;
      rdr.readAsDataURL(blob);
    });
  }, [W, H]);
  const pngBuf = Buffer.from(b64, 'base64');
  const pngName = 'custom-png-to-tiff-qa-7741.png';
  const pngPath = path.join(t.fixtures, pngName);
  fs.writeFileSync(pngPath, pngBuf);
  t.note(`custom png bytes=${pngBuf.length} path=${pngPath} head=${[...pngBuf.subarray(0, 4)].join(',')}`);
  t.assert(pngBuf.length > 2000 && pngBuf[0] === 0x89 && pngBuf[1] === 0x50, `generated genuine PNG ${W}x${H} (${pngBuf.length} bytes, 89 50 magic)`);
  const srcDims = pngDimensions(pngBuf);
  t.note(`png IHDR dims: ${JSON.stringify(srcDims)}`);
  t.assert(srcDims && srcDims.w === W && srcDims.h === H, `custom PNG IHDR dimensions are ${W}x${H} (got ${srcDims && srcDims.w}x${srcDims && srcDims.h})`);

  // --- Upload OUR custom PNG (real customer use case, not Try sample) ---
  await t.uploadFirst([pngName]);
  let label = '';
  for (let i = 0; i < 40; i++) {
    label = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-file-label], [data-file-label]');
      const base = el ? (el.textContent || '') : '';
      return base + ' || ' + (document.body ? document.body.innerText.slice(0, 3000) : '');
    }).catch(() => '');
    if (/custom-png-to-tiff-qa-7741\.png/.test(label)) break;
    await t.page.waitForTimeout(300);
  }
  t.note(`after upload label snippet: ${label.slice(0, 600)}`);
  t.assert(/custom-png-to-tiff-qa-7741\.png/.test(label), 'UI shows uploaded custom-png-to-tiff-qa-7741.png filename');

  // Custom action: resize IF width/height fields exist on this build; otherwise original dims are expected.
  let expectedW = W, expectedH = H;
  const sizeFields = await t.page.evaluate(() => ({
    hasWidth: !!document.querySelector('input[name="width"]'),
    hasHeight: !!document.querySelector('input[name="height"]'),
    widthVal: document.querySelector('input[name="width"]')?.value || '',
    heightVal: document.querySelector('input[name="height"]')?.value || '',
  })).catch(() => ({}));
  t.note(`size fields after upload: ${JSON.stringify(sizeFields)}`);
  if (sizeFields.hasWidth && sizeFields.hasHeight) {
    expectedW = 180; expectedH = 120;
    await t.fill('width', '180');
    await t.fill('height', '120');
    const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
    const hVal = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
    t.assert(wVal === '180' && hVal === '120', `custom resize entered (width=${wVal}, height=${hVal})`);
  } else {
    t.note('no width/height resize fields on this build — expecting original 360x240 output (per audit)');
  }

  // --- Run like a customer ---
  await t.clickButton(/Convert PNG to TIFF/i);

  const poll = await pollForCustomTiff(t, 'custom-png-to-tiff-qa-7741', 90000);
  t.note(`poll: ${poll.kind} error=${poll.error || ''} dls=${JSON.stringify(poll.state?.dls || [])} output=${(poll.state?.outputText || '').slice(0, 300)}`);
  if (poll.kind === 'error') { t.assert(false, `png-to-tiff error: ${poll.error}`); return; }
  t.assert(poll.kind === 'output', 'conversion produced a .tiff result reflecting MY custom input stem');
  if (poll.state) {
    t.assert(/custom-png-to-tiff-qa-7741/.test(poll.state.resultText || poll.state.outputText || ''), 'result text mentions my custom filename');
  }
  if (poll.kind !== 'output') return;

  // Download: try link role first (harness helper), fall back to Download button if needed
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
  t.assert(/custom-png-to-tiff-qa-7741/i.test(tiffDl.name || ''), `download filename derived from custom input stem (got ${tiffDl.name})`);

  // --- Semantic verification: TIFF magic + IFD dimensions ---
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', t.slug, tiffDl.name);
  let buf;
  try { buf = fs.readFileSync(dlPath); }
  catch (e) { t.assert(false, `cannot read TIFF at ${dlPath}: ${String(e).slice(0, 200)}`); return; }
  t.note(`tiff head: ${[...buf.subarray(0, 4)].join(',')} bytes=${buf.length}`);
  t.assert(buf.length === tiffDl.bytes && buf.length > 500, 'downloaded file readable and matches saved size');
  t.assert(isTiff(buf), 'download magic is TIFF (II*\\0 little-endian or MM\\0* big-endian)');
  t.assert(!(buf[0] === 0x89 && buf[1] === 0x50), 'download is not still PNG');
  const dims = tiffDimensions(buf);
  t.note(`tiff dimensions: ${JSON.stringify(dims)} expected ${expectedW}x${expectedH}`);
  t.assert(!!dims, 'TIFF IFD dimensions parseable');
  if (dims) t.assert(dims.w === expectedW && dims.h === expectedH, `output TIFF at expected dimensions ${expectedW}x${expectedH} (got ${dims.w}x${dims.h})`);
}
