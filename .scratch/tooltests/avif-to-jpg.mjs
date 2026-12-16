import fs from 'node:fs';
import path from 'node:path';

function jpegDimensions(buf) {
  if (!buf || buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let off = 2;
  while (off + 9 < buf.length) {
    if (buf[off] !== 0xff) { off++; continue; }
    const marker = buf[off + 1];
    if ((marker === 0xc0 || marker === 0xc1 || marker === 0xc2) && off + 9 < buf.length) {
      const h = buf.readUInt16BE(off + 5);
      const w = buf.readUInt16BE(off + 7);
      return { w, h };
    }
    if (marker === 0xd9 || marker === 0xda) break;
    if (off + 3 >= buf.length) break;
    const len = buf.readUInt16BE(off + 2);
    if (len < 2) break;
    off += 2 + len;
  }
  return null;
}

function isAvif(buf) {
  if (!buf || buf.length < 16) return false;
  const ftyp = buf.subarray(4, 8).toString('ascii');
  const brand = buf.subarray(8, 12).toString('ascii');
  const compat = buf.subarray(8, Math.min(32, buf.length)).toString('ascii');
  return ftyp === 'ftyp' && (brand.startsWith('avif') || brand.startsWith('avis') || compat.includes('avif'));
}

export default async function run(t) {
  const BASE = process.env.TOOL_TEST_BASE || 'http://127.0.0.1:4361';

  // ---------- Phase A: generate a REAL AVIF via the png-to-avif tool ----------
  // Draw a custom distinctive PNG in-page (320x200, text "AVIF QA 7741")
  await t.page.goto(`${BASE}/image-tools/png-to-avif/`, { timeout: 45000, waitUntil: 'domcontentloaded' });
  await t.page.waitForTimeout(800);
  const hA = await t.page.locator('h1').first().textContent().catch(() => '');
  t.note(`png-to-avif heading: ${(hA || '').trim()}`);
  t.assert(/convert png to avif/i.test(hA || ''), `generator page heading is "Convert PNG to AVIF" (got: ${(hA || '').trim()})`);

  const pngB64 = await t.page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 320; canvas.height = 200;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 320, 200);
    grad.addColorStop(0, '#7c3aed'); grad.addColorStop(1, '#06b6d4');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 320, 200);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 30px sans-serif';
    ctx.fillText('AVIF QA 7741', 28, 96);
    ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(270, 160, 22, 0, Math.PI * 2); ctx.fill();
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    const buf = await blob.arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  });
  t.assert(!!pngB64 && pngB64.length > 1000, 'drew custom 320x200 PNG in-page for AVIF generation');
  const srcPngPath = path.join(t.fixtures, 'custom-avif-source-7741.png');
  fs.writeFileSync(srcPngPath, Buffer.from(pngB64, 'base64'));
  t.note(`custom source PNG: ${srcPngPath} ${fs.statSync(srcPngPath).size} bytes`);

  const dlBeforeA = t.downloads.length;
  await t.uploadFirst([srcPngPath]);
  await t.page.waitForTimeout(800);
  // poll recognized
  let recogA = false;
  for (let i = 0; i < 20; i++) {
    const s = await t.page.evaluate(() => {
      const txt = document.body.innerText || '';
      const btn = [...document.querySelectorAll('button')].find((b) => /convert png to avif/i.test(b.textContent || ''));
      return { hasName: txt.includes('custom-avif-source-7741.png'), btnDisabled: btn ? btn.disabled : null };
    }).catch(() => null);
    if (s && s.hasName) { recogA = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recogA, 'png-to-avif recognized uploaded custom PNG');

  await t.clickButton(/convert png to avif/i);
  let avifReady = false;
  for (let i = 0; i < 90; i++) {
    if (t.downloads.length > dlBeforeA) { avifReady = true; break; }
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`png-to-avif error poll ${i}: ${err}`); break; }
    const hasLink = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    if (hasLink) { avifReady = true; break; }
    await t.page.waitForTimeout(1000);
  }
  const errA = await t.errorText().catch(() => '');
  t.note(`png-to-avif settled avifReady=${avifReady} err=${errA} downloads=${t.downloads.length}`);
  t.assert(avifReady, 'png-to-avif produced a download (real AVIF generated)');
  if (!avifReady) {
    t.assert(false, `AVIF generation failed err=${errA}`);
    return;
  }
  await t.clickDownloadLink();
  await t.page.waitForTimeout(1000);
  const dlA = await t.saveDownloads();
  t.note(`phaseA downloads: ${JSON.stringify(dlA)}`);
  // find avif download file on disk and verify magic
  let avifPath = null;
  let avifBytes = 0;
  for (const d of dlA) {
    const p = path.join(process.cwd(), '.scratch', 'downloads', 'avif-to-jpg', d.name);
    try {
      const buf = fs.readFileSync(p);
      if (isAvif(buf)) { avifPath = p; avifBytes = buf.length; break; }
      t.note(`phaseA candidate ${d.name} not avif magic ftyp=${buf.subarray(4,8).toString('ascii')} brand=${buf.subarray(8,12).toString('ascii')}`);
    } catch {}
  }
  t.assert(!!avifPath, 'downloaded file has real AVIF ftyp/avif brand magic');
  if (!avifPath) return;
  t.assert(avifBytes > 500, `generated AVIF non-empty (${avifBytes} bytes)`);
  // copy to a stable fixture path for phase B upload
  const fixtureAvif = path.join(t.fixtures, 'custom-qa-7741.avif');
  fs.copyFileSync(avifPath, fixtureAvif);
  t.note(`copied generated AVIF to ${fixtureAvif}`);

  // ---------- Phase B: avif-to-jpg as a customer ----------
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(/convert avif to jpg/i.test(h), `heading is "Convert AVIF to JPG" (got: ${h.trim()})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'AVIF file picker present');
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`file accept: ${accept}`);
  t.assert(/\.avif|image\/avif/i.test(accept || ''), `file input accepts AVIF (.avif) — got ${accept}`);
  const convertText = await t.page.locator('button[data-run]').first().textContent().catch(() => '');
  t.assert(/convert avif to jpg/i.test(convertText || ''), `primary "Convert AVIF to JPG" button present (got: ${(convertText || '').trim()})`);
  const hasQuality = await t.page.locator('input[name="quality"]').count();
  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  t.assert(hasQuality > 0 && hasWidth > 0 && hasHeight > 0, `size/quality fields present (w=${hasWidth} h=${hasHeight} q=${hasQuality})`);
  const bodyTop = await t.page.evaluate(() => document.body.innerText.slice(0, 2000)).catch(() => '');
  t.assert(/AVIF/.test(bodyTop), 'page body mentions AVIF source format');

  const dlBeforeB = t.downloads.length;
  t.note(`downloads before phaseB convert: ${dlBeforeB}`);

  // PRIMARY real use case: upload OUR generated AVIF (not Try sample), custom resize 160x100 quality 80
  await t.uploadFirst([fixtureAvif]);
  await t.page.waitForTimeout(800);
  let recogB = false;
  for (let i = 0; i < 20; i++) {
    const s = await t.page.evaluate(() => {
      const txt = document.body.innerText || '';
      const btn = [...document.querySelectorAll('button')].find((b) => /convert avif to jpg/i.test(b.textContent || ''));
      return { hasName: txt.includes('custom-qa-7741.avif'), btnDisabled: btn ? btn.disabled : null, has320: /320/.test(txt) };
    }).catch(() => null);
    t.note(`after-upload poll ${i}: ${JSON.stringify(s)}`);
    if (s && s.hasName) { recogB = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recogB, 'uploaded custom AVIF filename is shown/recognized');

  await t.fill('width', '160');
  await t.fill('height', '100');
  await t.fill('quality', '80');
  const qVal = await t.page.locator('input[name="quality"]').inputValue().catch(() => '');
  const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
  t.assert(qVal === '80' && wVal === '160' && hVal === '100', `custom options entered (width=${wVal}, height=${hVal}, quality=${qVal})`);

  await t.clickButton(/convert avif to jpg/i);

  // Poll until NEW download / download link appears (avoid waitSettled false-positive from phase A downloads)
  let settledB = false;
  let errB = '';
  for (let i = 0; i < 90; i++) {
    errB = await t.errorText().catch(() => '');
    if (errB) break;
    if (t.downloads.length > dlBeforeB) { settledB = true; break; }
    const hasLink = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    if (hasLink) { settledB = true; break; }
    await t.page.waitForTimeout(1000);
  }
  t.note(`phaseB settled=${settledB} err=${errB} downloads=${t.downloads.length}`);
  if (errB) { t.assert(false, `tool error: ${errB}`); return; }
  t.assert(settledB, 'AVIF-to-JPG conversion produced output/download (new download after custom AVIF)');

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(800);
  const dl = await t.saveDownloads();
  t.note(`all downloads: ${JSON.stringify(dl)}`);
  // The JPG is the newest download; find by magic/name
  let jpgInfo = null;
  for (const d of dl) {
    const p = path.join(process.cwd(), '.scratch', 'downloads', 'avif-to-jpg', d.name);
    try {
      const buf = fs.readFileSync(p);
      if (buf[0] === 0xff && buf[1] === 0xd8 && /\.(jpe?g)$/i.test(d.name || '')) jpgInfo = { ...d, buf, path: p };
    } catch {}
  }
  t.assert(!!jpgInfo, 'download captured is a JPEG (.jpg file with FF D8 magic)');
  if (jpgInfo) {
    t.assert(jpgInfo.bytes > 1000, `JPG download non-empty (${jpgInfo.bytes} bytes)`);
    t.assert(jpgInfo.magic === 'jpeg', `JPG download harness magic is jpeg (got ${jpgInfo.magic}, name=${jpgInfo.name})`);
    const dims = jpegDimensions(jpgInfo.buf);
    t.note(`jpeg dimensions: ${JSON.stringify(dims)} name=${jpgInfo.name}`);
    t.assert(!!dims, 'JPEG SOF dimensions parseable');
    if (dims) t.assert(dims.w === 160 && dims.h === 100, `output resized to custom 160x100 (got ${dims.w}x${dims.h})`);
  }
}
