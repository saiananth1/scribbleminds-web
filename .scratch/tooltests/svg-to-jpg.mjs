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
  const h = await t.heading();
  t.note(`heading: ${(h || '').trim()}`);
  t.assert(/convert svg to jpg/i.test(h || ''), `heading is "Convert SVG to JPG" (got: ${(h || '').trim()})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'SVG file picker present');
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`file accept: ${accept}`);
  t.assert(/\.svg|image\/svg/i.test(accept || ''), `file input accepts SVG (.svg) — got ${accept}`);

  const convertText = await t.page.locator('button[data-run]').first().textContent().catch(() => '');
  t.note(`primary button: ${(convertText || '').trim()}`);
  t.assert(/convert svg to jpg/i.test(convertText || ''), `primary "Convert SVG to JPG" button present (got: ${(convertText || '').trim()})`);

  const hasWidth = await t.page.locator('input[name="width"]').count();
  const hasHeight = await t.page.locator('input[name="height"]').count();
  const hasQuality = await t.page.locator('input[name="quality"]').count();
  t.assert(hasWidth > 0 && hasHeight > 0 && hasQuality > 0, `size/quality fields present (w=${hasWidth} h=${hasHeight} q=${hasQuality})`);

  // OWN realistic custom SVG input (distinct from sample.svg 160x100 blue/white):
  // 480x240, teal background, orange bar, white circle + amber rect.
  const customName = 'custom-svg-to-jpg-9182.svg';
  const customPath = path.join(t.fixtures, customName);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="240" viewBox="0 0 480 240">
  <rect width="480" height="240" fill="#0f766e"/>
  <rect x="0" y="150" width="480" height="90" fill="#f59e0b"/>
  <circle cx="120" cy="90" r="52" fill="#ffffff"/>
  <rect x="220" y="52" width="200" height="56" fill="#e11d48"/>
  <text x="36" y="200" font-family="sans-serif" font-size="28" font-weight="700" fill="#111827">SVGQA9182</text>
</svg>`;
  fs.writeFileSync(customPath, svg);
  t.assert(fs.statSync(customPath).size > 100, `wrote custom 480x240 SVG (${fs.statSync(customPath).size} bytes)`);

  const dlBefore = t.downloads.length;

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(800);

  let recog = false;
  for (let i = 0; i < 24; i++) {
    const s = await t.page.evaluate((name) => {
      const txt = document.body.innerText || '';
      const btn = [...document.querySelectorAll('button')].find((b) => /convert svg to jpg/i.test(b.textContent || ''));
      return { hasName: txt.includes(name), btnDisabled: btn ? btn.disabled : null };
    }, customName).catch(() => null);
    t.note(`after-upload poll ${i}: ${JSON.stringify(s)}`);
    if (s && s.hasName) { recog = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recog, 'uploaded custom SVG filename is shown/recognized');

  const errEarly = await t.errorText().catch(() => '');
  if (errEarly) t.note(`early error text: ${errEarly}`);

  // Custom customer action: resize to 200x100, quality 85 (different from original 480x240 and from sample 160x100)
  await t.fill('width', '200');
  await t.fill('height', '100');
  await t.fill('quality', '85');
  const wVal = await t.page.locator('input[name="width"]').inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').inputValue().catch(() => '');
  const qVal = await t.page.locator('input[name="quality"]').inputValue().catch(() => '');
  t.note(`options width=${wVal} height=${hVal} quality=${qVal}`);
  t.assert(wVal === '200' && hVal === '100' && qVal === '85', `custom options entered (width=${wVal}, height=${hVal}, quality=${qVal})`);

  await t.clickButton(/convert svg to jpg/i);

  let settled = false;
  let err = '';
  for (let i = 0; i < 70; i++) {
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
  t.assert(settled, 'SVG-to-JPG conversion produced output/download for custom SVG');

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(800);

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);

  let jpgInfo = null;
  for (const d of dl) {
    const p = path.join(process.cwd(), '.scratch', 'downloads', 'svg-to-jpg', d.name);
    try {
      const buf = fs.readFileSync(p);
      if (buf[0] === 0xff && buf[1] === 0xd8 && /\.(jpe?g)$/i.test(d.name || '')) jpgInfo = { ...d, buf, path: p };
    } catch {}
  }
  t.assert(!!jpgInfo, 'download captured is a JPEG (.jpg file with FF D8 magic)');
  if (jpgInfo) {
    t.assert(jpgInfo.bytes > 500, `JPG download non-empty (${jpgInfo.bytes} bytes)`);
    t.assert(jpgInfo.magic === 'jpeg', `JPG download harness magic is jpeg (got ${jpgInfo.magic}, name=${jpgInfo.name})`);
    const dims = jpegDimensions(jpgInfo.buf);
    t.note(`jpeg dimensions: ${JSON.stringify(dims)} name=${jpgInfo.name}`);
    t.assert(!!dims, 'JPEG SOF dimensions parseable');
    if (dims) t.assert(dims.w === 200 && dims.h === 100, `output resized to custom 200x100 (got ${dims.w}x${dims.h})`);
  }
}
