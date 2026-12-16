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
  t.assert(/convert psd to jpg/i.test(h), `heading is "Convert PSD to JPG" (got: ${h.trim()})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'PSD file picker present');
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`file accept: ${accept}`);
  t.assert(/\.psd|photoshop/i.test(accept || ''), `file input accepts PSD (.psd) — got ${accept}`);

  const convertBtn = t.page.locator('button[data-run]').first();
  const convertText = await convertBtn.textContent().catch(() => '');
  t.note(`primary button: ${(convertText || '').trim()}`);
  t.assert(/convert psd to jpg/i.test(convertText || ''), `primary "Convert PSD to JPG" button present (got: ${(convertText || '').trim()})`);

  const hasQuality = await t.page.locator('input[name="quality"]').count();
  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  t.assert(hasQuality > 0 && hasWidth > 0 && hasHeight > 0, `size/quality fields present (w=${hasWidth} h=${hasHeight} q=${hasQuality})`);

  const psdPath = path.join(process.cwd(), 'tests', 'fixtures', 'image-tools', 'layers.psd');
  t.assert(fs.existsSync(psdPath), `real PSD fixture exists at ${psdPath}`);
  if (!fs.existsSync(psdPath)) return;
  const psdBuf = fs.readFileSync(psdPath);
  t.note(`PSD fixture bytes=${psdBuf.length} header=${psdBuf.subarray(0, 4).toString('ascii')}`);
  t.assert(psdBuf.subarray(0, 4).toString('ascii') === '8BPS', 'fixture has PSD 8BPS header');
  t.assert(psdBuf.length > 500, `fixture non-empty (${psdBuf.length} bytes)`);

  const dlBefore = t.downloads.length;

  // PRIMARY real use case: upload OUR real PSD (not Try sample), custom resize 24x12 + quality 80
  await t.uploadFirst([psdPath]);
  await t.page.waitForTimeout(800);

  let recog = false;
  for (let i = 0; i < 20; i++) {
    const s = await t.page.evaluate(() => {
      const txt = document.body.innerText || '';
      const btn = [...document.querySelectorAll('button')].find((b) => /convert psd to jpg/i.test(b.textContent || ''));
      return { hasName: txt.includes('layers.psd'), btnDisabled: btn ? btn.disabled : null, snippet: txt.slice(0, 800) };
    }).catch(() => null);
    t.note(`after-upload poll ${i}: ${JSON.stringify(s && { hasName: s.hasName, btnDisabled: s.btnDisabled })}`);
    if (s && s.hasName) { recog = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recog, 'uploaded custom layers.psd filename is shown/recognized');

  // Custom parameter change distinct from defaults / 48x24 original
  await t.fill('width', '24');
  await t.fill('height', '12');
  await t.fill('quality', '80');
  const qVal = await t.page.locator('input[name="quality"]').inputValue().catch(() => '');
  const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
  t.assert(qVal === '80' && wVal === '24' && hVal === '12', `custom options entered (width=${wVal}, height=${hVal}, quality=${qVal})`);

  await t.clickButton(/convert psd to jpg/i);

  // Poll until NEW download link / download appears (avoid waitSettled placeholder false-positive)
  let settled = false;
  let err = '';
  for (let i = 0; i < 90; i++) {
    err = await t.errorText().catch(() => '');
    if (err) break;
    if (t.downloads.length > dlBefore) { settled = true; break; }
    const hasLink = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    if (hasLink) { settled = true; break; }
    await t.page.waitForTimeout(1000);
  }
  t.note(`settled=${settled} err=${err} downloads=${t.downloads.length}`);
  if (err) { t.assert(false, `tool error: ${err}`); return; }
  t.assert(settled, 'PSD-to-JPG conversion produced output/download for custom PSD');

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(800);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'a download was captured');

  let jpgInfo = null;
  for (const d of dl) {
    const p = path.join(process.cwd(), '.scratch', 'downloads', 'psd-to-jpg', d.name);
    try {
      const buf = fs.readFileSync(p);
      if (buf[0] === 0xff && buf[1] === 0xd8 && /\.(jpe?g)$/i.test(d.name || '')) jpgInfo = { ...d, buf, path: p };
    } catch {}
  }
  t.assert(!!jpgInfo, 'download captured is a JPEG (.jpg file with FF D8 magic)');
  if (jpgInfo) {
    t.assert(jpgInfo.bytes > 100, `JPG download non-empty (${jpgInfo.bytes} bytes)`);
    t.assert(jpgInfo.magic === 'jpeg', `JPG harness magic is jpeg (got ${jpgInfo.magic}, name=${jpgInfo.name})`);
    const dims = jpegDimensions(jpgInfo.buf);
    t.note(`jpeg dimensions: ${JSON.stringify(dims)} name=${jpgInfo.name}`);
    t.assert(!!dims, 'JPEG SOF dimensions parseable');
    if (dims) t.assert(dims.w === 24 && dims.h === 12, `output resized to custom 24x12 from 48x24 PSD (got ${dims.w}x${dims.h})`);
  }
}
