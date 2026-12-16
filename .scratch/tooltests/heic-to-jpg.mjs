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
  t.assert(/convert heic to jpg/i.test(h), `heading is "Convert HEIC to JPG" (got: ${h.trim()})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'HEIC file picker present');
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`file accept: ${accept}`);
  t.assert(/\.heic|image\/heic/i.test(accept || ''), `file input accepts HEIC (.heic) — got ${accept}`);

  const convertText = await t.page.locator('button[data-run]').first().textContent().catch(() => '');
  t.note(`primary button [data-run]: ${(convertText || '').trim()}`);
  t.assert(/convert heic to jpg/i.test(convertText || ''), `primary "Convert HEIC to JPG" button present (got: ${(convertText || '').trim()})`);

  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  const hasQuality = await t.page.locator('input[name="quality"]').count();
  t.assert(hasWidth > 0 && hasHeight > 0 && hasQuality > 0, `size/quality fields present (w=${hasWidth} h=${hasHeight} q=${hasQuality})`);

  const bodyTop = await t.page.evaluate(() => document.body.innerText.slice(0, 3000)).catch(() => '');
  t.assert(/HEIC/.test(bodyTop), 'page body mentions HEIC source format');
  t.note(`body snippet: ${bodyTop.slice(0, 400).replace(/\n/g, ' | ')}`);

  // PRIMARY real use case: a realistic full-size iPhone HEIC photo (4032x3024),
  // uploaded by the customer (not Try sample), resized to a shareable 800x600.
  const heicPath = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/phone-size.heic';
  t.assert(fs.existsSync(heicPath), `real HEIC fixture exists at ${heicPath} (${fs.existsSync(heicPath) ? fs.statSync(heicPath).size : 0} bytes)`);
  if (!fs.existsSync(heicPath)) return;

  const dlBefore = t.downloads.length;
  await t.uploadFirst([heicPath]);
  await t.page.waitForTimeout(1000);

  let recog = false;
  let recogInfo = null;
  for (let i = 0; i < 30; i++) {
    const s = await t.page.evaluate(() => {
      const txt = document.body.innerText || '';
      const btn = [...document.querySelectorAll('button')].find((b) => /convert heic to jpg/i.test(b.textContent || ''));
      return { hasName: txt.includes('phone-size.heic'), btnDisabled: btn ? btn.disabled : null, has4032: /4032/.test(txt), has3024: /3024/.test(txt) };
    }).catch(() => null);
    recogInfo = s;
    if (s && s.hasName) { recog = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`after-upload: ${JSON.stringify(recogInfo)}`);
  t.assert(recog, 'uploaded phone-size.heic filename is shown/recognized');

  // Custom customer action beyond defaults/Try-sample: resize to 800x600, quality 85.
  await t.fill('width', '800');
  await t.fill('height', '600');
  await t.fill('quality', '85');
  const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
  const qVal = await t.page.locator('input[name="quality"]').inputValue().catch(() => '');
  t.assert(wVal === '800' && hVal === '600' && qVal === '85', `custom options entered (width=${wVal}, height=${hVal}, quality=${qVal})`);

  await t.clickButton(/convert heic to jpg/i);

  // Poll until a NEW download link appears or an error surfaces (avoid waitSettled false positives).
  let settled = false;
  let err = '';
  for (let i = 0; i < 120; i++) {
    err = await t.errorText().catch(() => '');
    if (err) break;
    if (t.downloads.length > dlBefore) { settled = true; break; }
    const state = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      const link = anchors.find((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      return { hasLink: !!link, linkText: link ? (link.textContent || '').trim() : '' };
    }).catch(() => ({ hasLink: false }));
    if (state.hasLink) { settled = true; t.note(`poll ${i}: download link "${state.linkText}"`); break; }
    if (i % 15 === 0) t.note(`poll ${i}: waiting for HEIC decode/convert...`);
    await t.page.waitForTimeout(1000);
  }
  t.note(`settled=${settled} err=${err} downloads=${t.downloads.length}`);
  if (err) { t.assert(false, `tool error: ${err}`); return; }
  t.assert(settled, 'HEIC-to-JPG conversion produced output/download for custom resized phone photo');

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(1200);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);

  let jpgInfo = null;
  for (const d of dl) {
    const p = path.join(process.cwd(), '.scratch', 'downloads', 'heic-to-jpg', d.name);
    try {
      const buf = fs.readFileSync(p);
      if (buf[0] === 0xff && buf[1] === 0xd8 && /\.(jpe?g)$/i.test(d.name || '')) jpgInfo = { ...d, buf, path: p };
    } catch {}
  }
  t.assert(!!jpgInfo, 'download captured is a JPEG (.jpg file with FF D8 magic)');
  if (!jpgInfo) return;

  t.assert(jpgInfo.bytes > 5000, `JPG download non-empty (${jpgInfo.bytes} bytes, name=${jpgInfo.name})`);
  t.assert(jpgInfo.magic === 'jpeg', `JPG harness magic is jpeg (got ${jpgInfo.magic})`);
  t.assert(/phone-size\.jpg$/i.test(jpgInfo.name), `download name is phone-size.jpg (got ${jpgInfo.name})`);
  // JPEG must end with EOI marker FF D9
  const last2 = jpgInfo.buf[jpgInfo.buf.length - 2] === 0xff && jpgInfo.buf[jpgInfo.buf.length - 1] === 0xd9;
  t.assert(last2, 'JPEG ends with FF D9 EOI marker (complete file, not truncated)');

  const dims = jpegDimensions(jpgInfo.buf);
  t.note(`jpeg dimensions: ${JSON.stringify(dims)}`);
  t.assert(!!dims, 'JPEG SOF dimensions parseable');
  if (dims) {
    t.assert(dims.w === 800 && dims.h === 600, `output resized to custom 800x600 (from 4032x3024 source, got ${dims.w}x${dims.h})`);
  }

  // Decode in-browser as a final semantic check that the browser can render it at 800x600.
  try {
    const decoded = await t.page.evaluate(async (data) => {
      const blob = new Blob([new Uint8Array(data)], { type: 'image/jpeg' });
      const bmp = await createImageBitmap(blob);
      const c = document.createElement('canvas');
      c.width = bmp.width; c.height = bmp.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(bmp, 0, 0);
      const px = ctx.getImageData(Math.floor(bmp.width / 2), Math.floor(bmp.height / 2), 1, 1).data;
      return { w: bmp.width, h: bmp.height, center: [px[0], px[1], px[2], px[3]] };
    }, [...jpgInfo.buf]);
    t.note(`browser-decoded: ${JSON.stringify(decoded)}`);
    t.assert(decoded.w === 800 && decoded.h === 600, `browser decodes output as 800x600 bitmap (got ${decoded.w}x${decoded.h})`);
  } catch (e) {
    t.assert(false, `browser decode of output failed: ${String(e).slice(0, 200)}`);
  }
}
