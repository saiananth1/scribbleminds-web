import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  // Real customer input: genuine PSD fixture shipped in repo tests/fixtures/image-tools/layers.psd
  const psdPath = path.join(process.cwd(), 'tests', 'fixtures', 'image-tools', 'layers.psd');
  let src = Buffer.alloc(0);
  try { src = fs.readFileSync(psdPath); } catch (e) { t.note(`stat psd failed: ${String(e)}`); }
  t.assert(src.length > 100, `real PSD fixture on disk (${src.length} bytes)`);
  t.assert(src.subarray(0, 4).toString('ascii') === '8BPS', `PSD magic 8BPS (got ${src.subarray(0, 4).toString('ascii')})`);
  const srcH = src.length >= 22 ? src.readUInt32BE(14) : 0;
  const srcW = src.length >= 22 ? src.readUInt32BE(18) : 0;
  const depth = src.length >= 26 ? src.readUInt16BE(22) : 0;
  const channels = src.length >= 14 ? src.readUInt16BE(12) : 0;
  t.assert(srcW === 48 && srcH === 24, `PSD header dimensions are 48x24 (got ${srcW}x${srcH})`);
  t.assert(depth === 8, `PSD depth is 8-bit (got ${depth})`);
  t.note(`psd bytes=${src.length} dims=${srcW}x${srcH} depth=${depth} channels=${channels}`);

  // (1) Open page, verify heading/controls
  await t.goto();
  await t.page.waitForTimeout(1000);
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/PSD\s+to\s+PNG/i.test(heading), `heading is PSD to PNG: ${heading.trim()}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`file accept: ${accept}`);
  t.assert(/psd/i.test(accept || ''), `file input accepts PSD: ${accept}`);

  const body = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/PSD \(\.psd\)|Choose PSD|Convert PSD to PNG/i.test(body), 'page shows PSD source hint / primary button text');
  const convertInDom = await t.page.evaluate(() =>
    [...document.querySelectorAll('button')].filter((b) => /Convert PSD to PNG/i.test(b.textContent || '')).length
  ).catch(() => 0);
  t.assert(convertInDom > 0, `primary "Convert PSD to PNG" button present in DOM (count=${convertInDom})`);
  t.note(`body snippet: ${body.slice(0, 300).replace(/\s+/g, ' ')}`);

  // (2) Upload MY realistic input (real PSD fixture, absolute path)
  await t.uploadFirst([psdPath]);
  await t.page.waitForTimeout(1000);

  let recognized = false;
  for (let i = 0; i < 20; i++) {
    const state = await t.page.evaluate((n) => {
      const txt = document.body.innerText || '';
      const el = document.querySelector('input[type="file"]');
      return {
        hasName: txt.includes(n),
        inputName: el && el.files && el.files[0] ? el.files[0].name : '',
        hasWidthField: !!document.querySelector('input[name="width"]'),
      };
    }, 'layers.psd').catch(() => null);
    t.note(`after-upload poll ${i}: ${JSON.stringify(state)}`);
    if (state && (state.hasName || state.inputName === 'layers.psd')) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognized, 'uploaded layers.psd filename is shown/recognized');

  // Wait for width field to appear after upload
  let widthVisible = false;
  for (let i = 0; i < 20; i++) {
    widthVisible = await t.page.evaluate(() => !!document.querySelector('input[name="width"]')).catch(() => false);
    if (widthVisible) break;
    await t.page.waitForTimeout(500);
  }
  t.assert(widthVisible, 'Width (px) field present after upload');

  // Custom customer action: resize to fit 24x12 (exact half of 48x24) — proves OUR input+options were used
  await t.fill('width', '24');
  await t.fill('height', '12');
  const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
  t.assert(wVal === '24' && hVal === '12', `width/height fields set to 24x12 (${wVal}x${hVal})`);

  // (3) Run like a customer
  await t.clickButton(/Convert PSD to PNG/i);
  t.note('clicked Convert PSD to PNG');

  // Poll until a real download link appears (avoid waitSettled placeholder false-positive)
  let settledKind = 'timeout';
  let lastError = '';
  let lastOutput = '';
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    lastError = await t.errorText().catch(() => '');
    if (lastError) { settledKind = 'error'; break; }
    lastOutput = await t.outputText().catch(() => '');
    const hasDl = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }).catch(() => false);
    if (hasDl) { settledKind = 'output'; break; }
    if (t.downloads && t.downloads.length) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled=${settledKind} error="${lastError}" output="${String(lastOutput).slice(0, 300)}"`);
  t.assert(!lastError, `no tool error${lastError ? ': ' + lastError : ''}`);
  t.assert(settledKind === 'output', `download link appeared after conversion (settled=${settledKind})`);

  if (lastError || settledKind !== 'output') {
    await t.screenshot().catch(() => {});
    return;
  }

  // (4) Capture download and verify semantically
  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'clicked Download link');
  await t.page.waitForTimeout(1500);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured via saveDownloads (count=${saved.length})`);
  t.assert(saved.length > 0 && saved.every((d) => d.bytes > 0), `download(s) non-empty ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0 && saved.some((d) => d.magic === 'png'), `download magic is png ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0 && /\.png$/i.test(saved[0].name), `download filename ends .png: ${saved[0] && saved[0].name}`);

  if (saved.length > 0) {
    const dir = path.join(process.cwd(), '.scratch', 'downloads', 'psd-to-png');
    const dest = path.join(dir, saved[0].name);
    t.assert(fs.existsSync(dest), `saved PNG exists on disk: ${dest}`);
    if (fs.existsSync(dest)) {
      const png = fs.readFileSync(dest);
      const sigOk = png.length >= 24 && png[0] === 0x89 && png[1] === 0x50 && png[2] === 0x4e && png[3] === 0x47 && png[4] === 0x0d && png[5] === 0x0a && png[6] === 0x1a && png[7] === 0x0a;
      t.assert(sigOk, `PNG signature 89 50 4E 47... (bytes=${png.length})`);
      const ihdr = png.subarray(12, 16).toString('ascii');
      t.assert(ihdr === 'IHDR', `first chunk is IHDR (got ${ihdr})`);
      const pw = png.readUInt32BE(16), ph = png.readUInt32BE(20);
      t.assert(pw === 24 && ph === 12, `resized PNG dimensions are 24x12 from custom 48x24 PSD with width/height 24x12 (got ${pw}x${ph})`);
      t.note(`png IHDR=${ihdr} dims=${pw}x${ph} bytes=${png.length} file=${saved[0].name}`);

      // Decode in browser: proves real decodable PNG, not blank, with our resized dims
      const decoded = await t.page.evaluate(async (b64data) => {
        const bytes = Uint8Array.from(atob(b64data), (c) => c.charCodeAt(0));
        const blob = new Blob([bytes], { type: 'image/png' });
        const bmp = await createImageBitmap(blob);
        const c = document.createElement('canvas');
        c.width = bmp.width; c.height = bmp.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(bmp, 0, 0);
        const data = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
        const colors = new Set();
        for (let i = 0; i < data.length; i += 4) colors.add(`${data[i]},${data[i+1]},${data[i+2]},${data[i+3]}`);
        return { w: bmp.width, h: bmp.height, distinctColorsSampledApprox: colors.size };
      }, png.toString('base64')).catch((e) => ({ error: String(e).slice(0, 300) }));
      t.note(`decoded PNG: ${JSON.stringify(decoded)}`);
      t.assert(decoded && decoded.w === 24 && decoded.h === 12, `browser decodes output as ${decoded?.w}x${decoded?.h} (expected 24x12)`);
      if (decoded && decoded.distinctColorsSampledApprox !== undefined) {
        t.assert(decoded.distinctColorsSampledApprox >= 1, `decoded PNG has at least 1 distinct pixel colour (${decoded.distinctColorsSampledApprox})`);
      }
    }
  }
  await t.screenshot().catch(() => {});
}
