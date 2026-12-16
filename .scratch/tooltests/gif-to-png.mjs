import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.assert(/GIF\s+to\s+PNG/i.test(heading), `heading is GIF to PNG: ${heading.trim()}`);
  t.note(`heading: ${heading.trim()}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.assert(/gif/i.test(accept || ''), `file input accepts GIF: ${accept}`);

  const controls = await t.page.evaluate(() => {
    const body = document.body.innerText || '';
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    return { btns, hasGifHint: /GIF \(\.gif\)/.test(body), hasUseSample: /Try sample/i.test(body) };
  }).catch(() => ({}));
  t.note(`controls: ${JSON.stringify(controls).slice(0, 1200)}`);
  t.assert(controls.hasGifHint, 'page shows GIF (.gif) source hint');

  // PRIMARY real use case: upload our OWN realistic animated GIF (96x64, 3 frames)
  // from fixtures — not the 1x1 sample.gif used by Try sample.
  const gifName = 'custom-anim.gif';
  const gifPath = path.join(t.fixtures, gifName);
  t.assert(fs.existsSync(gifPath), `custom GIF fixture exists: ${gifPath}`);
  if (fs.existsSync(gifPath)) {
    const buf = fs.readFileSync(gifPath);
    const magic = buf.subarray(0, 6).toString('ascii');
    const gw = buf.readUInt16LE(6), gh = buf.readUInt16LE(8);
    t.assert(magic.startsWith('GIF8'), `custom input has GIF8 magic (${magic} bytes=${buf.length})`);
    t.assert(gw === 96 && gh === 64, `custom GIF header is 96x64 (${gw}x${gh}) distinct from 1x1 sample`);
    t.note(`custom GIF ${gifPath} bytes=${buf.length} dims=${gw}x${gh}`);
  }

  await t.uploadFirst([gifName]);
  await t.page.waitForTimeout(1000);

  let recognized = false;
  for (let i = 0; i < 20; i++) {
    const state = await t.page.evaluate((n) => {
      const txt = document.body.innerText || '';
      const el = document.querySelector('input[type="file"]');
      return {
        hasName: txt.includes(n),
        inputName: el && el.files && el.files[0] ? el.files[0].name : '',
        has96: /96/.test(txt),
      };
    }, gifName).catch(() => null);
    t.note(`after-upload poll ${i}: ${JSON.stringify(state)}`);
    if (state && (state.hasName || state.inputName === gifName)) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognized, 'uploaded custom GIF filename is shown/recognized');

  const widthVisibleAfterUpload = await t.page.evaluate(() =>
    /Width \(px\)/.test(document.body.innerText || '') && !!document.querySelector('input[name="width"]')
  ).catch(() => false);
  t.assert(widthVisibleAfterUpload, 'Width (px) field present after upload');

  // Custom customer action: resize to fit 48x32 (exact half of 96x64).
  // If width/height are not editable, the conversion at original size still proves
  // our input via IHDR dims; we branch based on actual field presence so we don't
  // assert a false resize. First try to set them.
  let customResize = false;
  try {
    await t.fill('width', '48');
    await t.fill('height', '32');
    const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
    const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
    t.note(`width/height set to ${wVal}x${hVal}`);
    customResize = (wVal === '48' && hVal === '32');
    t.assert(customResize, `width/height fields set to 48x32 (${wVal}x${hVal})`);
  } catch (e) {
    t.note(`could not set width/height: ${String(e).slice(0, 300)}`);
    t.assert(false, `width/height fields settable to 48x32: ${String(e).slice(0, 200)}`);
  }

  const convertCount = await t.page.getByRole('button', { name: /Convert GIF to PNG/i }).count();
  t.assert(convertCount > 0, `Convert GIF to PNG button present after upload (count=${convertCount})`);
  t.note(`Convert button count after upload=${convertCount}`);

  await t.clickButton(/Convert GIF to PNG/i);
  t.note('clicked Convert GIF to PNG');

  // Poll until a real download link appears (avoid placeholder/default false-positive).
  let settledKind = 'timeout';
  let lastError = '';
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    lastError = await t.errorText().catch(() => '');
    if (lastError) { settledKind = 'error'; break; }
    const hasDl = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    if (hasDl) { settledKind = 'output'; break; }
    if (t.downloads && t.downloads.length) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled=${settledKind} error=${lastError}`);
  t.assert(!lastError, `no tool error${lastError ? ': ' + lastError : ''}`);
  t.assert(settledKind === 'output', `download link appeared (settled=${settledKind})`);

  // Poll briefly for output text reflecting our file, to avoid placeholder.
  let outText = '';
  for (let i = 0; i < 10; i++) {
    outText = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    }).catch(() => '');
    if (outText && outText.length > 2) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`output-snippet: ${String(outText).slice(0, 600).replace(/\s+/g, ' ')}`);

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'clicked Download link');
  await t.page.waitForTimeout(1200);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured via saveDownloads (count=${saved.length})`);
  t.assert(saved.length > 0 && saved.every((d) => d.bytes > 0), `download(s) non-empty ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0 && saved.some((d) => d.magic === 'png'), `download magic is png ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0 && /\.png$/i.test(saved[0].name), `download filename ends .png: ${saved[0] && saved[0].name}`);

  if (saved.length > 0) {
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'gif-to-png', saved[0].name);
    t.assert(fs.existsSync(dest), `saved PNG exists on disk: ${dest}`);
    if (fs.existsSync(dest)) {
      const png = fs.readFileSync(dest);
      const sigOk = png[0] === 0x89 && png[1] === 0x50 && png[2] === 0x4e && png[3] === 0x47 && png[4] === 0x0d && png[5] === 0x0a && png[6] === 0x1a && png[7] === 0x0a;
      t.assert(sigOk, `PNG signature 89 50 4E 47... (bytes=${png.length})`);
      const ihdr = png.subarray(12, 16).toString('ascii');
      t.assert(ihdr === 'IHDR', `first chunk is IHDR (got ${ihdr})`);
      const pw = png.readUInt32BE(16), ph = png.readUInt32BE(20);
      if (customResize) {
        t.assert(pw === 48 && ph === 32, `resized PNG dimensions are 48x32 from custom 96x64 GIF (got ${pw}x${ph})`);
      } else {
        t.assert(pw === 96 && ph === 64, `PNG dimensions are 96x64 from custom GIF (got ${pw}x${ph})`);
      }
      t.note(`png IHDR=${ihdr} dims=${pw}x${ph} bytes=${png.length} file=${saved[0].name}`);
    }
  }
}
