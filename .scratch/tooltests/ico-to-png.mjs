import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  const ico = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/multi-size-smallest-first.ico';
  t.assert(fs.existsSync(ico), `custom ICO fixture exists: ${ico}`);
  const srcBuf = fs.readFileSync(ico);
  t.assert(srcBuf.length > 100 && srcBuf[0] === 0 && srcBuf[1] === 0, `custom ICO has ICO magic header (${srcBuf.length} bytes)`);

  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading=${h}`);
  t.assert(/Convert ICO to PNG/i.test(h), `heading is Convert ICO to PNG (got: ${h})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `file input present (count=${fileCount})`);

  // Note: Convert button is rendered after a file is chosen (verified: only CHOOSE ICO before upload)
  const chooseVisible = await t.page.getByRole('button', { name: /CHOOSE ICO/i }).first().isVisible().catch(() => false);
  t.assert(chooseVisible, 'Choose ICO button visible before upload');

  // Primary real use case: upload MY OWN multi-size ICO (16px first, 48px largest last)
  await t.uploadFirst([ico]);
  await t.page.waitForTimeout(800);

  const convertBtn = t.page.getByRole('button', { name: 'Convert ICO to PNG' });
  let btnOk = false;
  for (let i = 0; i < 20; i++) {
    if ((await convertBtn.count()) >= 1 && (await convertBtn.first().isVisible().catch(() => false))) { btnOk = true; break; }
    await t.page.waitForTimeout(400);
  }
  t.assert(btnOk, 'primary Convert ICO to PNG button appears after upload');

  const bodyAfterUpload = await t.page.evaluate(() => document.body.innerText.slice(0, 4000)).catch(() => '');
  t.note(`after upload contains filename: ${bodyAfterUpload.includes('multi-size-smallest-first')}`);
  t.assert(bodyAfterUpload.includes('multi-size-smallest-first'), 'page reflects uploaded custom file name multi-size-smallest-first.ico');

  await t.clickButton('Convert ICO to PNG');

  // Poll until output reflects OUR custom input (download link for that exact filename), not placeholder
  let linkVisible = false;
  let errText = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    errText = await t.errorText().catch(() => '');
    if (errText) break;
    const link = t.page.getByRole('link', { name: /Download image multi-size-smallest-first\.png/i });
    if ((await link.count()) > 0 && (await link.first().isVisible().catch(() => false))) { linkVisible = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`poll done linkVisible=${linkVisible} err=${errText}`);
  t.assert(!errText, `no tool error after convert (err=${errText || 'none'})`);
  t.assert(linkVisible, 'Download image multi-size-smallest-first.png link appeared for custom input');

  if (!linkVisible) {
    const settled = await t.waitSettled(5000);
    t.note(`settled fallback ${JSON.stringify(settled).slice(0, 500)}`);
    return;
  }

  const clicked = await t.clickDownloadLink(/Download image multi-size-smallest-first\.png/i);
  t.assert(clicked, 'clickDownloadLink clicked the PNG download');
  await t.page.waitForTimeout(800);

  const saved = await t.saveDownloads();
  t.note(`saved=${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, 'at least one download captured');
  const dl = saved.find((d) => /multi-size-smallest-first\.png$/i.test(d.name)) || saved[0];
  t.assert(!!dl, 'download entry for custom PNG present');
  if (dl) {
    t.assert(dl.bytes > 0, `download non-empty (${dl.bytes} bytes)`);
    t.assert(dl.magic === 'png', `download magic is png (got ${dl.magic})`);
    t.assert(/multi-size-smallest-first\.png$/i.test(dl.name), `download name is multi-size-smallest-first.png (got ${dl.name})`);
  }

  // Semantic verify from saved file bytes: PNG IHDR dimensions must be largest entry 48x48
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'ico-to-png', dl?.name || 'multi-size-smallest-first.png');
  let pngBuf = null;
  try { pngBuf = fs.readFileSync(dlPath); } catch (e) { t.note(`read dl failed ${e}`); }
  if (pngBuf) {
    t.assert(pngBuf[0] === 0x89 && pngBuf[1] === 0x50 && pngBuf[2] === 0x4e && pngBuf[3] === 0x47, 'PNG signature 89 50 4E 47');
    t.assert(pngBuf.subarray(12, 16).toString() === 'IHDR', 'PNG IHDR chunk present');
    const w = pngBuf.readUInt32BE(16), hh = pngBuf.readUInt32BE(20);
    t.note(`PNG dimensions ${w}x${hh}`);
    t.assert(w === 48 && hh === 48, `PNG dimensions are largest ICO entry 48x48 for smallest-first fixture (got ${w}x${hh})`);

    // Pixel semantics in browser: red at (8,12), transparent alpha at (40,12) — as per fixture design
    const pix = await t.page.evaluate(async (data) => {
      const bmp = await createImageBitmap(new Blob([new Uint8Array(data)], { type: 'image/png' }));
      const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
      const ctx = c.getContext('2d'); ctx.drawImage(bmp, 0, 0);
      const redPx = [...ctx.getImageData(8, 12, 1, 1).data];
      const alphaPx = [...ctx.getImageData(40, 12, 1, 1).data];
      return { w: bmp.width, h: bmp.height, redPx, alphaPx };
    }, [...pngBuf]).catch((e) => ({ error: String(e) }));
    t.note(`pixels=${JSON.stringify(pix)}`);
    t.assert(pix && pix.w === 48 && pix.h === 48, `browser-decoded PNG is 48x48 (got ${pix?.w}x${pix?.h})`);
    if (pix?.redPx) t.assert(pix.redPx[0] > pix.redPx[1] + 55 && pix.redPx[0] > pix.redPx[2] + 55, `pixel (8,12) is red-dominant (got ${pix.redPx})`);
    if (pix?.alphaPx) t.assert(pix.alphaPx[3] === 0, `pixel (40,12) alpha is 0 transparent (got ${pix.alphaPx})`);
  } else {
    t.assert(false, 'could not read saved PNG for semantic check');
  }
}
