import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  const CUSTOM_PRESET = 'youtube-thumbnail'; // 1280x720 per registry/social-extras
  const CUSTOM_MODE = 'fit';
  const CUSTOM_BG = '#ffcc00'; // yellow letterbox bars in fit mode

  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/social image resizer/i.test(h), `heading is Social Image Resizer (got: ${h.trim()})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  const presetCount = await t.page.locator('select[name="preset"]').count();
  const modeCount = await t.page.locator('select[name="mode"]').count();
  const bgCount = await t.page.locator('input[name="background"], input[type="color"]').count();
  t.note(`controls file=${fileCount} preset=${presetCount} mode=${modeCount} bg=${bgCount}`);
  t.assert(fileCount >= 1, `file upload control present (${fileCount})`);
  t.assert(presetCount >= 1, `preset select present (${presetCount})`);
  t.assert(modeCount >= 1, `mode select present (${modeCount})`);
  t.assert(bgCount >= 1, `background control present (${bgCount})`);

  // Primary real use case: upload our own fixture (480x300 sample.png, blue gradient)
  await t.uploadFirst(['sample.png']);
  await t.page.waitForTimeout(800);

  // Custom realistic choices (NOT defaults: defaults are instagram-post/cover/#ffffff)
  try { await t.fill('preset', CUSTOM_PRESET); } catch (e) {
    t.note(`preset fill fallback: ${e.message}`);
    await t.page.locator('select[name="preset"]').selectOption(CUSTOM_PRESET);
  }
  try { await t.fill('mode', CUSTOM_MODE); } catch (e) {
    t.note(`mode fill fallback: ${e.message}`);
    await t.page.locator('select[name="mode"]').selectOption(CUSTOM_MODE);
  }
  try { await t.fill('background', CUSTOM_BG); } catch (e) {
    t.note(`bg fill fallback: ${e.message}`);
    await t.page.locator('input[name="background"]').first().evaluate((el, v) => {
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, CUSTOM_BG);
  }

  const presetVal = await t.page.locator('select[name="preset"]').inputValue().catch(() => '');
  const modeVal = await t.page.locator('select[name="mode"]').inputValue().catch(() => '');
  const bgVal = await t.page.locator('input[name="background"]').first().inputValue().catch(() => '');
  t.note(`set values preset="${presetVal}" mode="${modeVal}" bg="${bgVal}"`);
  t.assert(presetVal === CUSTOM_PRESET, `custom preset entered: ${presetVal}`);
  t.assert(modeVal === CUSTOM_MODE, `custom mode entered: ${modeVal}`);
  t.assert(bgVal.toLowerCase() === CUSTOM_BG.toLowerCase(), `custom background entered: ${bgVal}`);

  // Run the tool the way a customer would
  await t.clickButton(/social image resizer/i);

  // Poll until output reflects OUR custom input (1280x720 / fit / youtube-thumbnail),
  // not default placeholder output. waitSettled can false-positive, so don't rely on it alone.
  let output = '';
  let probe = { meta: false, dl: false, snippet: '' };
  let settledKind = 'timeout';
  for (let i = 0; i < 60; i++) {
    const err = await t.errorText().catch(() => '');
    if (err) { settledKind = 'error'; t.note(`poll ${i} error: ${err}`); break; }
    output = await t.outputText().catch(() => '');
    probe = await t.page.evaluate(() => {
      const txt = document.body ? document.body.innerText : '';
      const anchors = [...document.querySelectorAll('a')];
      const m = txt.match(/.{0,60}(?:1280×720|1280x720|youtube-thumbnail).{0,80}/);
      return {
        meta: /1280\s*[×x]\s*720/.test(txt) && /fit/.test(txt),
        mentionsPreset: /youtube-thumbnail/i.test(txt),
        dl: anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:'))),
        snippet: m ? m[0] : (txt.match(/.{0,40}resized.{0,80}/) || [''])[0],
      };
    }).catch(() => ({ meta: false, dl: false, snippet: '' }));
    t.note(`poll ${i}: meta=${probe.meta} preset=${probe.mentionsPreset} dl=${probe.dl} snippet="${probe.snippet}" outputLen=${output.length}`);
    if (probe.dl && probe.meta) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settledKind=${settledKind} output="${output.slice(0, 400)}" probe=${JSON.stringify(probe)}`);

  const errFinal = await t.errorText().catch(() => '');
  t.assert(settledKind !== 'error' && !errFinal, `no tool error (kind=${settledKind} err=${errFinal})`);
  t.assert(probe.meta, `output meta reflects custom 1280x720 fit resize (meta=${probe.meta})`);
  t.assert(probe.dl, `download/result link appeared after run (dl=${probe.dl})`);

  // Semantic pixel check: result preview should be 1280x720 with yellow (#ffcc00) fit bars at corners
  await t.page.waitForTimeout(800);
  const pix = await t.page.evaluate(() => {
    const scope = document.querySelector('[data-wb-output]') || document;
    let imgs = [...scope.querySelectorAll('img')].filter((i) => i.src && (i.src.startsWith('blob:') || i.src.startsWith('data:')));
    if (!imgs.length) imgs = [...document.querySelectorAll('img')].filter((i) => i.src && i.src.startsWith('blob:'));
    if (!imgs.length) return { count: 0, w: 0, h: 0, yellowCorners: 0 };
    const img = imgs[imgs.length - 1];
    if (!img.naturalWidth) return { count: imgs.length, w: 0, h: 0, yellowCorners: 0, notLoaded: true };
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const w = c.width, hgt = c.height;
    const data = ctx.getImageData(0, 0, w, hgt).data;
    const isYellow = (x, y) => {
      const i = (y * w + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      return r > 200 && g > 170 && g < 235 && b < 90;
    };
    // corners + left/right bar centers (sample 480x300 fit into 1280x720 -> bars ~64px wide)
    let yellow = 0, checked = 0;
    const points = [[2, 2], [w - 3, 2], [2, hgt - 3], [w - 3, hgt - 3], [10, Math.floor(hgt / 2)], [w - 11, Math.floor(hgt / 2)]];
    for (const [x, y] of points) { if (x >= 0 && y >= 0 && x < w && y < hgt) { checked++; if (isYellow(x, y)) yellow++; } }
    return { count: imgs.length, w, h: hgt, yellowCorners: yellow, checked };
  }).catch((e) => ({ count: -1, w: 0, h: 0, yellowCorners: 0, error: String(e) }));
  t.note(`pixel check: ${JSON.stringify(pix)}`);
  t.assert(pix && pix.w === 1280 && pix.h === 720, `result preview dimensions 1280x720 (got ${pix && pix.w}x${pix && pix.h})`);
  t.assert(pix && pix.yellowCorners >= 3, `yellow fit background bars at corners from custom bg #ffcc00 (yellow=${pix && pix.yellowCorners}/${pix && pix.checked})`);

  // Download the result and verify file semantically
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  t.assert(clicked, 'download link clicked');
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length >= 1, `at least one download captured (${dl.length})`);
  if (dl.length) {
    const d = dl[dl.length - 1];
    t.assert(d.bytes > 0, `download non-empty (${d.name} ${d.bytes} bytes)`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
    t.assert(/1280x720/.test(d.name), `download filename contains 1280x720 (got ${d.name})`);
    // Verify actual PNG IHDR dimensions from saved bytes
    try {
      const filePath = path.join(process.cwd(), '.scratch', 'downloads', 'social-image-resizer', d.name);
      const buf = fs.readFileSync(filePath);
      const pngW = buf.readUInt32BE(16);
      const pngH = buf.readUInt32BE(20);
      const ihdr = buf.subarray(12, 16).toString();
      t.note(`png header ${ihdr} ${pngW}x${pngH} file=${filePath}`);
      t.assert(ihdr === 'IHDR' && pngW === 1280 && pngH === 720, `PNG IHDR dimensions 1280x720 (got ${pngW}x${pngH})`);
    } catch (e) {
      t.assert(false, `could not read saved PNG header: ${e.message}`);
    }
  }
}
