import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/browser.*mockup|screenshot mockup/i.test(heading), `heading mentions Browser Mockup (got: ${heading.trim()})`);

  // Controls a customer would see
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'screenshot file picker present');
  const runText = await t.page.locator('button[data-run], [data-wb-run]').first().textContent().catch(() => '');
  t.assert(/render mockup/i.test(runText || ''), `primary "Render Mockup" button present (got: ${(runText || '').trim()})`);
  const colorCount = await t.page.locator('input[type="color"]').count();
  t.assert(colorCount > 0, 'backdrop color picker present');
  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/screenshot image/i.test(bodyText), 'page labels the Screenshot image field');
  t.assert(/backdrop color/i.test(bodyText), 'page labels the Backdrop color field');
  t.assert(/browser window|macOS-style browser window/i.test(bodyText), 'page explains wrapping screenshot in a browser window');

  // PRIMARY real use case with OWN realistic input (not Try sample):
  // upload sample.png fixture (480x300) and choose a custom warm backdrop #ffe8d6.
  const srcPath = path.join(t.fixtures, 'sample.png');
  const src = fs.readFileSync(srcPath);
  t.assert(src[0] === 0x89 && src[1] === 0x50, 'fixture sample.png is a real PNG');
  t.note(`custom input: sample.png ${src.length} bytes (480x300 screenshot fixture)`);
  const customBg = '#ffe8d6';

  await t.uploadFirst(['sample.png']);
  await t.page.waitForTimeout(800);
  const bodyAfter = await t.page.evaluate(() => document.body.innerText.slice(0, 3000)).catch(() => '');
  t.note(`after upload mentions sample.png: ${/sample\.png/i.test(bodyAfter)}`);

  // Set backdrop color like a customer (try harness fill, fall back to DOM set + events)
  let bgSet = false;
  try {
    await t.fill('background', customBg);
    const v = await t.page.locator('input[name="background"]').first().inputValue().catch(() => '');
    t.note(`harness fill background -> ${v}`);
    bgSet = v.toLowerCase() === customBg;
  } catch (e) {
    t.note(`harness fill(background) failed: ${String(e).slice(0, 200)}`);
  }
  if (!bgSet) {
    await t.page.evaluate((hex) => {
      const el = document.querySelector('input[name="background"], input[type="color"]');
      if (!el) return;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(el, hex);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, customBg).catch((e) => t.note(`dom bg set failed: ${String(e).slice(0, 200)}`));
    await t.page.waitForTimeout(300);
    const v2 = await t.page.locator('input[name="background"], input[type="color"]').first().inputValue().catch(() => '');
    t.note(`dom-set background -> ${v2}`);
    bgSet = v2.toLowerCase() === customBg;
  }
  t.assert(bgSet, `custom backdrop color ${customBg} applied to color input`);

  // Run the tool the way a customer would
  try {
    await t.clickButton(/render mockup/i);
  } catch (e) {
    t.note(`normal Render Mockup click blocked (${String(e).slice(0, 160)}), retrying with force click`);
    await t.page.locator('button[data-run], [data-wb-run]').first().click({ force: true, timeout: 10000 });
  }

  // Poll ourselves: placeholder output text may be non-empty before async render finishes.
  let settledKind = 'timeout';
  let settledError = '';
  for (let i = 0; i < 60; i++) {
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { settledKind = 'error'; settledError = errNow; break; }
    const ready = await t.page.evaluate(() => {
      const hasImg = !!document.querySelector('[data-wb-output] img');
      const meta = (document.querySelector('[data-wb-meta]')?.textContent || '').trim();
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && a.hasAttribute('download'));
      return (hasImg && hasDl) || /browser mockup/i.test(meta);
    }).catch(() => false);
    if (ready) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled(polled): ${settledKind} error=${settledError}`);
  if (settledKind === 'error') {
    t.assert(false, `tool error: ${settledError}`);
    return;
  }
  t.assert(settledKind === 'output', 'browser mockup render produced output/download');

  const meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
  const outputText = await t.outputText().catch(() => '');
  t.note(`meta: ${meta || ''} | outputText: ${(outputText || '').slice(0, 300)}`);
  t.assert(/framed screenshot inside browser mockup/i.test(`${meta || ''} ${outputText || ''}`), 'meta/output reports screenshot framed inside browser mockup');

  const previewCount = await t.page.locator('[data-wb-output] img').count().catch(() => 0);
  t.note(`preview img count in output: ${previewCount}`);
  t.assert(previewCount > 0, 'mockup preview image rendered in output');

  // Semantic pixel/dimension check on the preview:
  // source 480x300, pad 48 each side, topBar 42 => 576 x 438.
  // Corner pixel must be custom backdrop #ffe8d6 (255,232,214).
  // Pixel at (200, 69) inside top bar must be #1b2b3a (27,43,58).
  // Red traffic-light dot at (68, 69) must be #ff5f56.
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
    return { ok: true, w, h, corner: px(2, 2), topBar: px(200, 69), redDot: px(68, 69), center: px(Math.floor(w / 2), Math.floor(h / 2)) };
  }).catch((e) => ({ ok: false, reason: String(e).slice(0, 300) }));
  t.note(`pixel check: ${JSON.stringify(pixelInfo)}`);
  t.assert(!!pixelInfo.ok, `preview pixel check ran (${pixelInfo.reason || 'ok'})`);
  if (pixelInfo.ok) {
    t.assert(pixelInfo.w === 576 && pixelInfo.h === 438, `preview framed dimensions 576x438 = 480+2*48 by 300+2*48+42 (got ${pixelInfo.w}x${pixelInfo.h})`);
    const eq = (a, b) => Array.isArray(a) && a.length === 3 && a.every((v, i) => Math.abs(v - b[i]) <= 3);
    t.assert(eq(pixelInfo.corner, [255, 232, 214]), `corner pixel is custom backdrop #ffe8d6 (got ${JSON.stringify(pixelInfo.corner)})`);
    t.assert(eq(pixelInfo.topBar, [27, 43, 58]), `top-bar pixel is browser chrome #1b2b3a (got ${JSON.stringify(pixelInfo.topBar)})`);
    t.assert(eq(pixelInfo.redDot, [255, 95, 86]), `traffic-light dot pixel is #ff5f56 (got ${JSON.stringify(pixelInfo.redDot)})`);
  }

  // Download and verify magic / name / PNG IHDR dimensions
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
    t.assert(/browser-mockup\.png$/i.test(d.name || ''), `download filename ends browser-mockup.png (got ${d.name})`);
    t.assert(/sample/i.test(d.name || ''), `download filename keeps source stem sample (got ${d.name})`);
    try {
      const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'browser-mockup', d.name);
      const buf = fs.readFileSync(dlPath);
      const pngSig = buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
      t.assert(pngSig, 'download has PNG signature');
      const w = buf.length >= 24 ? buf.readUInt32BE(16) : -1;
      const h = buf.length >= 24 ? buf.readUInt32BE(20) : -1;
      t.assert(w === 576 && h === 438, `PNG IHDR framed dimensions 576x438 (got ${w}x${h})`);
      t.note(`verified PNG ${d.name}: ${buf.length} bytes, ${w}x${h}`);
    } catch (e) {
      t.note(`IHDR check read failed: ${String(e).slice(0, 200)}`);
      t.assert(false, `IHDR check read failed: ${String(e).slice(0, 120)}`);
    }
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
}
