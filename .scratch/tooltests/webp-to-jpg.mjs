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

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(/convert webp to jpg/i.test(h), `heading is "Convert WebP to JPG" (got: ${h.trim()})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `WebP file picker present (${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`file accept: ${accept}`);
  t.assert(/\.webp|image\/webp/i.test(accept || ''), `file input accepts WebP (.webp) — got ${accept}`);

  const convertText = await t.page.locator('button[data-run]').first().textContent().catch(() => '');
  t.assert(/convert webp to jpg/i.test(convertText || ''), `primary "Convert WebP to JPG" button present (got: ${(convertText || '').trim()})`);
  const hasQuality = await t.page.locator('input[name="quality"]').count();
  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  t.assert(hasQuality > 0 && hasWidth > 0 && hasHeight > 0, `size/quality fields present (w=${hasWidth} h=${hasHeight} q=${hasQuality})`);

  // ---------- Generate OUR OWN WebP: 360x240 purple canvas, text "WEBP QA 8842" ----------
  let uploadPath = null;
  let uploadName = '';
  let expectedSrcW = 360, expectedSrcH = 240;
  const webpB64 = await t.page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 360; canvas.height = 240;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 360, 240);
    grad.addColorStop(0, '#7c3aed'); grad.addColorStop(1, '#06b6d4');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 360, 240);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 30px sans-serif';
    ctx.fillText('WEBP QA 8842', 28, 96);
    ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(310, 190, 24, 0, Math.PI * 2); ctx.fill();
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.92));
    if (!blob) return '';
    const buf = await blob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }).catch((e) => { t.note(`webp generation eval error: ${e.message}`); return ''; });

  if (webpB64 && webpB64.length > 500) {
    const p = path.join(t.fixtures, 'custom-webp-qa-8842.webp');
    fs.writeFileSync(p, Buffer.from(webpB64, 'base64'));
    const buf = fs.readFileSync(p);
    const isWebp = buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
    t.note(`custom WebP: ${p} ${buf.length} bytes RIFF/WEBP=${isWebp} header=${buf.subarray(0, 12).toString('ascii')}`);
    t.assert(isWebp, 'generated custom input has real RIFF/WEBP magic');
    t.assert(buf.length > 500, `generated custom WebP non-empty (${buf.length} bytes)`);
    if (isWebp) { uploadPath = p; uploadName = 'custom-webp-qa-8842.webp'; }
  }
  if (!uploadPath) {
    // Fallback (not faked): use provided sample.webp fixture + custom resize below still proves our run
    uploadPath = path.join(t.fixtures, 'sample.webp');
    uploadName = 'sample.webp';
    expectedSrcW = 200; expectedSrcH = 140;
    t.note(`canvas WebP encode unavailable/empty; falling back to fixture ${uploadPath} (custom resize params still applied)`);
    const buf = fs.readFileSync(uploadPath);
    t.assert(buf.subarray(0, 4).toString('ascii') === 'RIFF', 'fallback sample.webp has RIFF/WebP magic');
  }

  const dlBefore = t.downloads.length;
  await t.uploadFirst([uploadPath]);
  await t.page.waitForTimeout(800);

  let recog = false;
  for (let i = 0; i < 20; i++) {
    const s = await t.page.evaluate((name) => {
      const txt = document.body.innerText || '';
      const btn = [...document.querySelectorAll('button')].find((b) => /convert webp to jpg/i.test(b.textContent || ''));
      return { hasName: txt.includes(name), btnDisabled: btn ? btn.disabled : null, hasSrc120: /120/.test(txt), has360: /360/.test(txt) };
    }, uploadName).catch(() => null);
    t.note(`after-upload poll ${i}: ${JSON.stringify(s)}`);
    if (s && s.hasName) { recog = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recog, `uploaded custom file ${uploadName} is shown/recognized`);

  // Custom realistic customer settings: half-size resize 180x120, quality 85 (src is 360x240)
  await t.fill('width', '180');
  await t.fill('height', '120');
  await t.fill('quality', '85');
  const qVal = await t.page.locator('input[name="quality"]').inputValue().catch(() => '');
  const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
  t.note(`entered options width=${wVal} height=${hVal} quality=${qVal} (source ${expectedSrcW}x${expectedSrcH})`);
  t.assert(qVal === '85' && wVal === '180' && hVal === '120', `custom options entered (width=${wVal}, height=${hVal}, quality=${qVal})`);

  await t.clickButton(/convert webp to jpg/i);

  // Poll until NEW download / download link appears after OUR click (avoid placeholder false-positive)
  let settled = false;
  let err = '';
  let sawCustomMeta = false;
  for (let i = 0; i < 90; i++) {
    err = await t.errorText().catch(() => '');
    if (err) break;
    if (t.downloads.length > dlBefore) { settled = true; break; }
    const probe = await t.page.evaluate(() => {
      const txt = document.body.innerText || '';
      const anchors = [...document.querySelectorAll('a')];
      return {
        dl: anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:'))),
        meta180x120: /180\s*(?:x|×)\s*120/i.test(txt),
        meta180: txt.includes('180'),
      };
    }).catch(() => ({ dl: false, meta180x120: false, meta180: false }));
    if (probe.meta180x120 || probe.meta180) sawCustomMeta = true;
    t.note(`poll ${i}: dl=${probe.dl} meta180=${probe.meta180} meta180x120=${probe.meta180x120}`);
    if (probe.dl) { settled = true; break; }
    await t.page.waitForTimeout(1000);
  }
  t.note(`settled=${settled} err=${err} sawCustomMeta=${sawCustomMeta} downloads=${t.downloads.length}`);
  if (err) { t.assert(false, `tool error: ${err}`); return; }
  t.assert(settled, 'WebP-to-JPG conversion produced output/download after clicking Convert with custom input/settings');
  if (!settled) return;

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(800);
  const dl = await t.saveDownloads();
  t.note(`all downloads: ${JSON.stringify(dl)}`);

  let jpgInfo = null;
  for (const d of dl) {
    const p = path.join(process.cwd(), '.scratch', 'downloads', 'webp-to-jpg', d.name);
    try {
      const buf = fs.readFileSync(p);
      t.note(`candidate ${d.name}: ${buf.length} bytes magic=${d.magic} head=${buf[0].toString(16)} ${buf[1].toString(16).padStart(2, '0')}`);
      if (buf[0] === 0xff && buf[1] === 0xd8) jpgInfo = { ...d, buf, path: p };
    } catch {}
  }
  t.assert(!!jpgInfo, 'download captured is a JPEG (FF D8 magic)');
  if (jpgInfo) {
    t.assert(/\.(jpe?g)$/i.test(jpgInfo.name || ''), `download filename is .jpg/.jpeg (got ${jpgInfo.name})`);
    t.assert(jpgInfo.bytes > 500, `JPG download non-empty (${jpgInfo.bytes} bytes)`);
    t.assert(jpgInfo.magic === 'jpeg', `JPG download harness magic is jpeg (got ${jpgInfo.magic})`);
    const dims = jpegDimensions(jpgInfo.buf);
    t.note(`jpeg dimensions: ${JSON.stringify(dims)} from ${jpgInfo.name}`);
    t.assert(!!dims, 'JPEG SOF dimensions parseable');
    if (dims) t.assert(dims.w === 180 && dims.h === 120, `output resized to custom 180x120 (got ${dims.w}x${dims.h}; source was ${expectedSrcW}x${expectedSrcH}, so this proves OUR custom run, not sample/default)`);
    // Not WebP anymore
    t.assert(!(jpgInfo.buf.subarray(0, 4).toString('ascii') === 'RIFF'), 'output is not RIFF/WebP (converted format)');
  }
}
