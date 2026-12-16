import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/macOS Window Frame/i.test(heading), `heading mentions macOS Window Frame (got: ${heading})`);

  // Controls a customer would see
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'image file picker present');
  const titleCount = await t.page.locator('input[name="title"]').count();
  t.assert(titleCount > 0, 'title text input present (name=title)');
  const runCount = await t.page.getByRole('button', { name: /macOS Window Frame/i }).count();
  t.assert(runCount > 0, '"macOS Window Frame" primary action button present');
  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/traffic lights/i.test(bodyText), 'page explains macOS window with traffic lights');
  // Title field may be labelled Title/window title
  t.note(`body snippet: ${(bodyText || '').slice(0, 500).replace(/\s+/g, ' ')}`);

  // PRIMARY real use case with OWN realistic input (not Try sample alone):
  // upload sample2.png fixture (300x220 distinct from default sample.png)
  // and set a custom realistic window title.
  const srcPath = path.join(t.fixtures, 'sample2.png');
  const src = fs.readFileSync(srcPath);
  t.assert(src[0] === 0x89 && src[1] === 0x50, 'fixture sample2.png is a real PNG');
  const srcW = src.readUInt32BE(16);
  const srcH = src.readUInt32BE(20);
  // Framed per source: pad 28 each side (+56 width), pad*2 + barH 44 (+100 height)
  const expectedW = srcW + 56;
  const expectedH = srcH + 100;
  t.note(`custom input: sample2.png ${src.length} bytes ${srcW}x${srcH} -> expected framed ${expectedW}x${expectedH}`);

  const customTitle = 'Quarterly Dashboard';
  await t.uploadFirst(['sample2.png']);
  await t.page.waitForTimeout(800);
  const afterUpload = await t.page.evaluate(() => document.body.innerText.slice(0, 3000)).catch(() => '');
  t.note(`after upload mentions sample2.png: ${/sample2\.png/i.test(afterUpload)}`);
  const fileLabel = await t.page.locator('[data-wb-file-label]').first().textContent().catch(() => '');
  t.note(`file label: ${fileLabel}`);

  // Set custom title like a customer
  let titleSet = false;
  try {
    await t.fill('title', customTitle);
    const v = await t.page.locator('input[name="title"]').first().inputValue().catch(() => '');
    t.note(`harness fill title -> ${v}`);
    titleSet = v === customTitle;
  } catch (e) {
    t.note(`harness fill(title) failed: ${String(e).slice(0, 200)}`);
  }
  if (!titleSet) {
    await t.page.evaluate((val) => {
      const el = document.querySelector('input[name="title"]');
      if (!el) return;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, customTitle).catch((e) => t.note(`dom title set failed: ${String(e).slice(0, 200)}`));
    await t.page.waitForTimeout(300);
    const v2 = await t.page.locator('input[name="title"]').first().inputValue().catch(() => '');
    titleSet = v2 === customTitle;
    t.note(`dom-set title -> ${v2}`);
  }
  t.assert(titleSet, `custom title "${customTitle}" applied to title input`);

  // Run the way a customer would
  try {
    await t.clickButton(/macOS Window Frame/i);
  } catch (e) {
    t.note(`normal button click blocked (${String(e).slice(0, 160)}), retrying force`);
    await t.page.getByRole('button', { name: /macOS Window Frame/i }).first().click({ force: true, timeout: 10000 });
  }

  // Poll ourselves: waitSettled can false-positive on placeholder output.
  let settledKind = 'timeout';
  let settledError = '';
  for (let i = 0; i < 60; i++) {
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { settledKind = 'error'; settledError = errNow; break; }
    const ready = await t.page.evaluate(() => {
      const hasImg = !!document.querySelector('[data-wb-output] img');
      const meta = (document.querySelector('[data-wb-meta]')?.textContent || '').trim();
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && (a.hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      return (hasImg && hasDl) || /macOS window frame rendered/i.test(meta);
    }).catch(() => false);
    if (ready) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled(polled): ${settledKind} error=${settledError}`);
  if (settledKind === 'error') {
    t.assert(false, `tool error: ${settledError}`);
    return;
  }
  t.assert(settledKind === 'output', 'run produced framed output/download');

  const meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
  const outputText = await t.outputText().catch(() => '');
  t.note(`meta: ${meta || ''} | outputText: ${(outputText || '').slice(0, 300)}`);
  t.assert(/macOS window frame rendered/i.test(`${meta || ''} ${outputText || ''}`), 'meta/output reports macOS window frame rendered');

  // Semantic pixel/dimension check on preview image:
  // expectedW x expectedH, traffic lights at (42,58) red #ff5f57, (68,58) yellow #febc2e, (94,58) green #28c840
  // top bar away from dots/title e.g. (200,22) should be #e6e6eb (230,230,235) for width >220
  const pixelInfo = await t.page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('[data-wb-output] img')];
    const img = imgs[imgs.length - 1];
    if (!img) return { ok: false, reason: 'no preview img' };
    if (!img.complete || !img.naturalWidth) await new Promise((r) => { img.onload = r; img.onerror = r; setTimeout(r, 3000); });
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return { ok: false, reason: 'preview not loaded' };
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const px = (x, y) => { const d = ctx.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]]; };
    return {
      ok: true, w, h,
      red: px(42, 58), yellow: px(68, 58), green: px(94, 58),
      topBar: px(Math.min(200, w - 20), 22),
      imageArea: px(38, 82),
    };
  }).catch((e) => ({ ok: false, reason: String(e).slice(0, 300) }));
  t.note(`pixel check: ${JSON.stringify(pixelInfo)} expected ${expectedW}x${expectedH}`);
  t.assert(!!pixelInfo.ok, `preview pixel check ran (${pixelInfo.reason || 'ok'})`);
  if (pixelInfo.ok) {
    t.assert(pixelInfo.w === expectedW && pixelInfo.h === expectedH, `preview framed dimensions ${expectedW}x${expectedH} = ${srcW}+56 by ${srcH}+100 (got ${pixelInfo.w}x${pixelInfo.h})`);
    const eq = (a, b) => Array.isArray(a) && a.length === 3 && a.every((v, i) => Math.abs(v - b[i]) <= 6);
    t.assert(eq(pixelInfo.red, [255, 95, 87]), `red traffic-light pixel at (42,58) is #ff5f57 (got ${JSON.stringify(pixelInfo.red)})`);
    t.assert(eq(pixelInfo.yellow, [254, 188, 46]), `yellow traffic-light pixel at (68,58) is #febc2e (got ${JSON.stringify(pixelInfo.yellow)})`);
    t.assert(eq(pixelInfo.green, [40, 200, 64]), `green traffic-light pixel at (94,58) is #28c840 (got ${JSON.stringify(pixelInfo.green)})`);
    t.assert(eq(pixelInfo.topBar, [230, 230, 235]), `top-bar pixel is macOS chrome #e6e6eb (got ${JSON.stringify(pixelInfo.topBar)})`);
    t.assert(!eq(pixelInfo.imageArea, [230, 230, 235]), `image-area pixel is source image, not chrome (got ${JSON.stringify(pixelInfo.imageArea)})`);
  }

  // Download and verify magic / name / PNG IHDR dimensions reflect custom upload
  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(600);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (dl.length) {
    const d = dl[0];
    t.assert(d.bytes > 1000, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic}, name=${d.name})`);
    t.assert(/macos-window-frame\.png$/i.test(d.name || ''), `download filename ends macos-window-frame.png (got ${d.name})`);
    t.assert(/sample2/i.test(d.name || ''), `download filename keeps source stem sample2 (got ${d.name})`);
    try {
      const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'macos-window-frame', d.name);
      const buf = fs.readFileSync(dlPath);
      const pngSig = buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
      t.assert(pngSig, 'download has PNG signature');
      const w = buf.length >= 24 ? buf.readUInt32BE(16) : -1;
      const h = buf.length >= 24 ? buf.readUInt32BE(20) : -1;
      t.assert(w === expectedW && h === expectedH, `PNG IHDR framed dimensions ${expectedW}x${expectedH} (got ${w}x${h})`);
      t.note(`verified PNG ${d.name}: ${buf.length} bytes, ${w}x${h}`);
    } catch (e) {
      t.note(`IHDR check read failed: ${String(e).slice(0, 200)}`);
      t.assert(false, `IHDR check read failed: ${String(e).slice(0, 120)}`);
    }
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
}
