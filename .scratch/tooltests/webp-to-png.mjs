import fs from 'node:fs';
import path from 'node:path';

function pngDims(buf) {
  if (!buf || buf.length < 24 || buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

export default async function run(t) {
  const W = 317, H = 211;
  const customName = 'custom-webp-to-png-qa7741.webp';
  const customPath = path.join(t.fixtures, customName);

  // 1) Page loads with right heading/controls
  await t.goto();
  await t.page.waitForTimeout(800);
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/convert webp to png/i.test(h), `heading is "Convert WebP to PNG" (got: ${h})`);
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `WebP file picker present (count=${fileCount})`);
  const btnText = await t.page.locator('button[data-run]').first().textContent().catch(() => '');
  t.assert(/convert webp to png/i.test(btnText || ''), `primary "Convert WebP to PNG" button present (got: ${(btnText || '').trim()})`);
  const widthCount = await t.page.locator('input[name="width"]').count();
  const heightCount = await t.page.locator('input[name="height"]').count();
  t.note(`width/height fields: w=${widthCount} h=${heightCount} (audit says this pair may have no resize settings)`);

  // 2) Generate a REAL custom WebP input in-page via canvas (distinct 317x211, not Try sample / not sample.webp)
  const webpB64 = await t.page.evaluate(async ([w, hgt]) => {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = hgt;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, w, hgt);
    grad.addColorStop(0, '#7c3aed'); grad.addColorStop(1, '#06b6d4');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, hgt);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 34px sans-serif';
    ctx.fillText('QA7741', 28, 78);
    ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(w - 52, hgt - 44, 26, 0, Math.PI * 2); ctx.fill();
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.92));
    if (!blob) return '';
    return await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  }, [W, H]).catch((e) => { t.note(`canvas webp gen error: ${String(e).slice(0, 300)}`); return ''; });

  t.assert(!!webpB64, 'generated custom WebP base64 from canvas (browser webp encoder)');
  if (!webpB64) return;
  const webpBuf = Buffer.from(webpB64, 'base64');
  fs.writeFileSync(customPath, webpBuf);
  const isWebp = webpBuf.length > 12 && webpBuf.subarray(0, 4).toString() === 'RIFF' && webpBuf.subarray(8, 12).toString() === 'WEBP';
  t.assert(isWebp, `custom input is real WebP (RIFF/WEBP, ${webpBuf.length} bytes) at ${customPath}`);
  t.assert(webpBuf.length > 500, `custom WebP non-empty (${webpBuf.length} bytes)`);
  if (!isWebp) return;

  // 3) Upload OWN custom WebP and run like a customer
  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(800);

  let recognized = false;
  for (let i = 0; i < 20; i++) {
    const txt = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    if (txt.includes(customName)) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognized, 'uploaded custom WebP filename is shown/recognized');

  // If width/height fields unexpectedly exist, leave blank to preserve original 317x211 (already distinctive proof).
  await t.clickButton(/convert webp to png/i);
  const settled = await t.waitSettled(60000);
  t.note(`settled: ${settled.kind} output=${(settled.output || '').slice(0, 400)}`);
  if (settled.kind === 'error') {
    t.assert(false, `tool error: ${settled.error}`);
    return;
  }
  t.assert(settled.kind === 'output', 'webp-to-png produced output/download');

  // Poll for download link reflecting OUR conversion (waitSettled can false-positive on placeholder)
  const downloadsBefore = t.downloads.length;
  let clicked = false;
  for (let i = 0; i < 40 && !clicked; i++) {
    clicked = await t.clickDownloadLink();
    if (!clicked) await t.page.waitForTimeout(1000);
  }
  t.assert(clicked, 'download link clicked');
  for (let i = 0; i < 30 && t.downloads.length <= downloadsBefore; i++) await t.page.waitForTimeout(500);
  t.assert(t.downloads.length > downloadsBefore, `PNG download captured (${t.downloads.length} total)`);

  const dl = await t.saveDownloads();
  t.note(`all downloads: ${JSON.stringify(dl)}`);
  const pngDls = dl.filter((d) => /\.png$/i.test(d.name || '') && d.bytes > 0);
  t.assert(pngDls.length > 0, 'PNG download captured via clickDownloadLink+saveDownloads');
  if (pngDls.length) {
    const d = pngDls[pngDls.length - 1];
    t.assert(d.bytes > 1000, `PNG download non-empty (${d.bytes} bytes, name=${d.name})`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'webp-to-png', d.name);
    const buf = fs.readFileSync(dlPath);
    const dims = pngDims(buf);
    t.note(`PNG dimensions: ${JSON.stringify(dims)} name=${d.name} bytes=${buf.length}`);
    t.assert(!!dims, 'PNG IHDR dimensions parseable');
    if (dims) t.assert(dims.w === W && dims.h === H, `output PNG preserves custom WebP size ${W}x${H} (got ${dims.w}x${dims.h})`);
  }
}
