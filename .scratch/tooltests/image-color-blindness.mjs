import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/image color blindness/i.test(heading), `heading is "Image Color Blindness" (got: "${heading}")`);

  // Controls a customer would see
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `image file picker present (count=${fileCount})`);

  const selectCount = await t.page.locator('select[name="type"]').count();
  t.assert(selectCount > 0, `type select present (count=${selectCount})`);
  let options = [];
  let defaultType = '';
  if (selectCount > 0) {
    options = await t.page.locator('select[name="type"] option').evaluateAll((els) => els.map((e) => e.value)).catch(() => []);
    defaultType = await t.page.locator('select[name="type"]').first().inputValue().catch(() => '');
  }
  t.note(`type options=${options.join(',')} default=${defaultType}`);
  t.assert(
    ['protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'].every((v) => options.includes(v)),
    `type select offers all four types (got: ${options.join(',')})`
  );
  t.assert(defaultType === 'deuteranopia', `type defaults to deuteranopia (got: "${defaultType}")`);

  const runText = await t.page.locator('button[data-run], [data-wb-run]').first().textContent().catch(() => '');
  t.note(`run button text: ${(runText || '').trim()}`);
  t.assert(/image color blindness/i.test(runText || ''), `primary "Image Color Blindness" button present (got: "${(runText || '').trim()}")`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/color blindness/i.test(bodyText), 'page explains color blindness preview');
  t.assert(/download/i.test(bodyText), 'page mentions downloading the result');

  // PRIMARY real use case with OUR OWN custom image (NOT Try sample, NOT a plain fixture):
  // 240x160, three vertical thirds: pure red | pure green | pure blue.
  // We will run with type=achromatopsia (NON-default). Expected matrix:
  //   each output channel = 0.299*R + 0.587*G + 0.114*B  (rows identical => R=G=B)
  //   red   (255,0,0) -> 76 gray
  //   green (0,255,0) -> 150 gray
  //   blue  (0,0,255) -> 29 gray
  // That ordering (green > red > blue) and pure grayness cannot come from the
  // default deuteranopia matrix (which would stay colourful), so it proves
  // our custom selection was applied.
  const b64 = await t.page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 240; c.height = 160;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ff0000'; ctx.fillRect(0, 0, 80, 160);
    ctx.fillStyle = '#00ff00'; ctx.fillRect(80, 0, 80, 160);
    ctx.fillStyle = '#0000ff'; ctx.fillRect(160, 0, 80, 160);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    return await new Promise((res) => { const rd = new FileReader(); rd.onload = () => res(String(rd.result).split(',')[1]); rd.readAsDataURL(blob); });
  });
  const customPath = path.join(t.fixtures, 'custom-cb-qa.png');
  fs.writeFileSync(customPath, Buffer.from(b64, 'base64'));
  const src = fs.readFileSync(customPath);
  t.assert(src[0] === 0x89 && src[1] === 0x50 && src[2] === 0x4e && src[3] === 0x47, 'custom input is a real PNG (magic)');
  const srcW = src.readUInt32BE(16), srcH = src.readUInt32BE(20);
  t.assert(srcW === 240 && srcH === 160, `custom input is 240x160 (got ${srcW}x${srcH})`);
  t.note(`custom input: custom-cb-qa.png ${src.length} bytes, 240x160 red|green|blue thirds`);

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(800);
  const fileLabel = await t.page.locator('[data-wb-file-label]').first().textContent().catch(() => '');
  t.note(`file label after upload: ${fileLabel || ''}`);
  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload mentions custom-cb-qa.png: ${/custom-cb-qa\.png/i.test(bodyAfter)}`);

  // Custom (non-default) option: achromatopsia
  await t.fill('type', 'achromatopsia');
  await t.page.waitForTimeout(300);
  const typeAfter = await t.page.locator('select[name="type"]').first().inputValue().catch(() => '');
  t.note(`type after fill: ${typeAfter}`);
  t.assert(typeAfter === 'achromatopsia', `type set to custom achromatopsia (got "${typeAfter}")`);

  // Run the way a customer would
  try {
    await t.clickButton(/^Image Color Blindness$/i);
  } catch (e) {
    t.note(`normal click blocked (${String(e).slice(0, 160)}), retrying force click on run button`);
    await t.page.locator('button[data-run], [data-wb-run]').first().click({ force: true, timeout: 10000 });
  }

  // Poll for the REAL result tied to OUR input + custom type (waitSettled can
  // false-positive on placeholder output text).
  let settledKind = 'timeout';
  let settledError = '';
  let combined = '';
  for (let i = 0; i < 60; i++) {
    const state = await t.page.evaluate(() => {
      const meta = (document.querySelector('[data-wb-meta]')?.textContent || '').trim();
      const out = document.querySelector('[data-wb-output]');
      const outText = out ? (out.textContent || '').trim() : '';
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && /achromatopsia\.png/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      const hasImg = !!document.querySelector('[data-wb-output] img');
      return { meta, outText, hasDl, hasImg };
    }).catch(() => ({ meta: '', outText: '', hasDl: false, hasImg: false }));
    combined = `${state.meta}\n${state.outText}\nimg=${state.hasImg} dl=${state.hasDl}`;
    if (state.hasDl && /custom-cb-qa-achromatopsia\.png\s*\(240\s*×\s*160\)/.test(`${state.meta} ${state.outText}`)) { settledKind = 'output'; break; }
    const errNow = await t.errorText().catch(() => '');
    if (errNow && i > 4) { settledKind = 'error'; settledError = errNow; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled(polled): ${settledKind} error=${settledError} combined=${combined.slice(0, 400).replace(/\s+/g, ' ')}`);
  if (settledKind === 'error') { t.assert(false, `tool error: ${settledError}`); return; }
  t.assert(settledKind === 'output', 'color-blindness produced download+meta for custom-cb-qa-achromatopsia.png (reflects custom input + achromatopsia)');

  const meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
  const outputText = (await t.outputText().catch(() => '')) || '';
  t.note(`meta: ${(meta || '').trim()} | outputText: ${outputText.slice(0, 200)}`);
  t.assert(/custom-cb-qa-achromatopsia\.png\s*\(240\s*×\s*160\)/.test(`${meta || ''} ${outputText}`), 'meta reports "custom-cb-qa-achromatopsia.png (240 × 160)"');

  const previewCount = await t.page.locator('[data-wb-output] img').count().catch(() => 0);
  t.note(`preview img count in output: ${previewCount}`);
  t.assert(previewCount > 0, 'preview image rendered in output');

  // Semantic pixel check on the preview:
  // achromatopsia => R=G=B everywhere; red->~76, green->~150, blue->~29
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
    const data = ctx.getImageData(0, 0, w, h).data;
    let sampled = 0, nonGray = 0, nonOpaque = 0;
    for (let i = 0; i < data.length; i += 4) {
      sampled++;
      if (!(data[i] === data[i + 1] && data[i + 1] === data[i + 2])) nonGray++;
      if (data[i + 3] !== 255) nonOpaque++;
    }
    const px = (x, y) => { const d = ctx.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2], d[3]]; };
    return {
      ok: true, w, h, sampled, nonGray, nonOpaque,
      redPx: px(40, 80),     // centre of red third
      greenPx: px(120, 80),  // centre of green third
      bluePx: px(200, 80),   // centre of blue third
      redTop: px(40, 20), greenTop: px(120, 20), blueTop: px(200, 20),
    };
  }).catch((e) => ({ ok: false, reason: String(e).slice(0, 300) }));
  t.note(`pixel check: ${JSON.stringify(pixelInfo)}`);
  t.assert(!!pixelInfo.ok, `preview pixel check ran (${pixelInfo.reason || 'ok'})`);
  if (pixelInfo.ok) {
    t.assert(pixelInfo.w === 240 && pixelInfo.h === 160, `preview dimensions preserved 240x160 (got ${pixelInfo.w}x${pixelInfo.h})`);
    t.assert(pixelInfo.sampled === 38400, `sampled all pixels (${pixelInfo.sampled})`);
    t.assert(pixelInfo.nonGray === 0, `every pixel is gray R=G=B under achromatopsia (nonGray=${pixelInfo.nonGray})`);
    t.assert(pixelInfo.nonOpaque === 0, `every pixel fully opaque (nonOpaque=${pixelInfo.nonOpaque})`);
    const close = (px, exp) => px.every((v, idx) => idx === 3 ? v === 255 : Math.abs(v - exp) <= 3);
    t.assert(close(pixelInfo.redPx, 76), `pure red simulates to ~76 gray (got ${pixelInfo.redPx}, expect [76,76,76,255])`);
    t.assert(close(pixelInfo.greenPx, 150), `pure green simulates to ~150 gray (got ${pixelInfo.greenPx}, expect [150,150,150,255])`);
    t.assert(close(pixelInfo.bluePx, 29), `pure blue simulates to ~29 gray (got ${pixelInfo.bluePx}, expect [29,29,29,255])`);
    t.assert(
      pixelInfo.greenPx[0] > pixelInfo.redPx[0] && pixelInfo.redPx[0] > pixelInfo.bluePx[0],
      `luminance ordering green>red>blue holds (${pixelInfo.greenPx[0]}>${pixelInfo.redPx[0]}>${pixelInfo.bluePx[0]})`
    );
    t.assert(
      JSON.stringify(pixelInfo.redTop) === JSON.stringify(pixelInfo.redPx),
      `red third is uniform top-to-centre (top=${pixelInfo.redTop} centre=${pixelInfo.redPx})`
    );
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
    t.assert(d.bytes > 100, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic}, name=${d.name})`);
    t.assert(/custom-cb-qa-achromatopsia\.png$/i.test(d.name || ''), `download filename is custom-cb-qa-achromatopsia.png (got ${d.name})`);
    try {
      const dlPath = path.join(path.dirname(t.fixtures), 'downloads', 'image-color-blindness', d.name);
      const buf = fs.readFileSync(dlPath);
      t.assert(buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a', 'download has PNG signature');
      const w = buf.length >= 24 ? buf.readUInt32BE(16) : -1;
      const h = buf.length >= 24 ? buf.readUInt32BE(20) : -1;
      t.assert(w === 240 && h === 160, `PNG IHDR dimensions preserved 240x160 (got ${w}x${h})`);
      t.assert(!buf.equals(src), 'download differs from source custom image (image was actually transformed)');
    } catch (e) {
      t.note(`IHDR check read failed: ${String(e).slice(0, 200)}`);
      t.assert(false, `downloaded PNG readable on disk (${String(e).slice(0, 120)})`);
    }
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
}
