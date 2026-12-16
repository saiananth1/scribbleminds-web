import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/remove image background/i.test(h), `heading is Remove image background (got: ${h.trim()})`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Background color sample|Color tolerance/i.test(bodyText), 'controls show Background color sample / Color tolerance');
  const hasFile = (await t.page.locator('input[type="file"]').count()) > 0;
  t.assert(hasFile, 'file input present');

  // Generate OWN realistic input in-page: 160x120 solid white background,
  // red circle in centre (foreground), small blue square at lower-right.
  // Corner-sampled flood fill from top-left (white) should clear bg to alpha 0
  // while leaving centre red opaque.
  const b64 = await t.page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 160; c.height = 120;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 160, 120);
    ctx.fillStyle = '#0033cc';
    ctx.fillRect(118, 84, 28, 24);
    ctx.fillStyle = '#d92323';
    ctx.beginPath(); ctx.arc(80, 60, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 14px sans-serif';
    ctx.fillText('QA', 72, 65);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    const buf = await blob.arrayBuffer();
    let bin = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  });
  t.assert(b64 && b64.length > 100, 'generated custom PNG input in page');
  const customPath = path.join(process.cwd(), '.scratch', 'fixtures', 'custom-remove-bg-qa.png');
  fs.mkdirSync(path.dirname(customPath), { recursive: true });
  fs.writeFileSync(customPath, Buffer.from(b64, 'base64'));
  t.note(`custom input: ${customPath} bytes=${fs.statSync(customPath).size}`);

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(800);

  // Custom parameter change (not just defaults): tolerance 20%, corner top-left
  try { await t.fill('corner', 'top-left'); t.note('set corner=top-left'); } catch (e) { t.note(`corner fill failed: ${e.message}`); }
  try { await t.fill('tolerance', '20'); t.note('set tolerance=20'); } catch (e) { t.note(`tolerance fill failed: ${e.message}`); }

  // Verify the form actually reflects 20 before running (avoid false-positive on default/sample)
  const tolVal = await t.page.locator('input[name="tolerance"], input[name*="tolerance"]').first().inputValue().catch(() => '');
  t.note(`tolerance value after fill: ${tolVal}`);
  t.assert(String(tolVal) === '20', `tolerance field set to 20 (got ${tolVal})`);

  await t.clickButton(/Remove image background/i);

  // Poll specifically for a blob download link / finished preview tied to OUR run,
  // rather than relying on waitSettled's generic output check.
  let dlInfo = null;
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`error during run: ${err}`); break; }
    dlInfo = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      const cand = anchors.find((a) => /download/i.test(a.textContent || '') && (a.getAttribute('href') || '').startsWith('blob:'));
      const preview = document.querySelector('img[alt*="finished" i], img[alt*="Preview of the finished" i]');
      return {
        href: cand ? cand.getAttribute('href') : null,
        text: cand ? (cand.textContent || '').trim() : '',
        previewVisible: preview ? !!(preview.offsetWidth || preview.offsetHeight) : false,
        previewSrcKind: preview ? ((preview.getAttribute('src') || '').slice(0, 20)) : '',
      };
    }).catch(() => null);
    if (dlInfo && dlInfo.href) break;
    await t.page.waitForTimeout(500);
  }
  const errFinal = await t.errorText().catch(() => '');
  t.note(`poll result: ${JSON.stringify(dlInfo)} err=${errFinal}`);
  t.assert(!!(dlInfo && dlInfo.href), 'download blob link appeared after Remove image background');
  t.assert(!errFinal, `no tool error (got: ${errFinal})`);

  if (dlInfo && dlInfo.href) {
    // Semantic pixel check in-page: fetch the result blob, decode, sample pixels.
    const pix = await t.page.evaluate(async (href) => {
      const res = await fetch(href);
      const blob = await res.blob();
      const bmp = await createImageBitmap(blob);
      const c = document.createElement('canvas');
      c.width = bmp.width; c.height = bmp.height;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bmp, 0, 0);
      const px = (x, y) => { const d = ctx.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2], d[3]]; };
      return {
        w: bmp.width, h: bmp.height, type: blob.type, size: blob.size,
        cornerTL: px(2, 2), cornerTR: px(bmp.width - 3, 2),
        leftEdge: px(2, 60), centre: px(80, 60), centreOff: px(65, 50),
        blueSquare: px(132, 96),
      };
    }, dlInfo.href).catch((e) => ({ error: String(e) }));
    t.note(`result pixels: ${JSON.stringify(pix)}`);
    t.assert(pix.w === 160 && pix.h === 120, `result dimensions 160x120 (got ${pix.w}x${pix.h})`);
    t.assert(pix.type === 'image/png' || (pix.size || 0) > 100, `result is PNG blob type=${pix.type} size=${pix.size}`);
    t.assert(pix.cornerTL && pix.cornerTL[3] === 0, `top-left background transparent alpha=0 (got ${JSON.stringify(pix.cornerTL)})`);
    t.assert(pix.cornerTR && pix.cornerTR[3] === 0, `top-right background transparent alpha=0 (got ${JSON.stringify(pix.cornerTR)})`);
    t.assert(pix.leftEdge && pix.leftEdge[3] === 0, `left-edge background transparent alpha=0 (got ${JSON.stringify(pix.leftEdge)})`);
    t.assert(pix.centre && pix.centre[3] === 255, `centre foreground opaque alpha=255 (got ${JSON.stringify(pix.centre)})`);
    // Centre is red circle but may contain white 'QA' text at exact centre; check offset point is red-dominant
    t.assert(pix.centreOff && pix.centreOff[3] === 255 && pix.centreOff[0] > 150 && pix.centreOff[0] > pix.centreOff[1] + 50 && pix.centreOff[0] > pix.centreOff[2] + 50,
      `foreground red preserved at offset centre (got ${JSON.stringify(pix.centreOff)})`);
    t.assert(pix.blueSquare && pix.blueSquare[3] === 255 && pix.blueSquare[2] > 120,
      `blue foreground square preserved opaque (got ${JSON.stringify(pix.blueSquare)})`);
  }

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  t.assert(clicked, 'download link clicked');
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via harness');
  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 0), 'download non-empty');
    t.assert(saved.some((d) => d.magic === 'png'), `download magic is png (got ${saved.map((d) => d.magic).join(',')})`);
    t.assert(saved.some((d) => /background|remove/i.test(d.name) || /\.png$/i.test(d.name)), `download name looks like png result: ${saved.map((d) => d.name).join(',')}`);
  }
}
