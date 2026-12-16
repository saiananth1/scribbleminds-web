import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(h && /Youtube Banner Image/i.test(h), `heading is Youtube Banner Image: "${h}"`);

  const controls = await t.page.evaluate(() => {
    const fileInputs = [...document.querySelectorAll('input[type="file"]')].map((e) => ({
      name: e.getAttribute('name'), id: e.id, accept: e.getAttribute('accept') || '',
    }));
    const selects = [...document.querySelectorAll('select')].map((e) => ({
      name: e.getAttribute('name'), id: e.id,
      options: [...e.options].map((o) => o.value), value: e.value,
    }));
    const colors = [...document.querySelectorAll('input[type="color"]')].map((e) => ({
      name: e.getAttribute('name'), value: e.value,
    }));
    const buttons = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    return { fileInputs, selects, colors, buttons };
  });
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.fileInputs.length > 0, 'file input present');
  t.assert(controls.fileInputs.some((f) => /png|jpg|jpeg/i.test(f.accept)), `file input accepts images: ${JSON.stringify(controls.fileInputs)}`);
  t.assert(controls.selects.some((s) => s.name === 'mode' && s.options.includes('cover') && s.options.includes('fit')), `mode select offers cover+fit: ${JSON.stringify(controls.selects)}`);
  t.assert(controls.buttons.some((b) => /Youtube Banner Image/i.test(b)), `primary button present: ${controls.buttons.join(' | ')}`);
  t.assert(controls.colors.some((c) => c.name === 'background'), `background color input present: ${JSON.stringify(controls.colors)}`);

  // PRIMARY custom use case: upload own photo.jpg (320x200) with NON-default mode=fit and custom bg
  const CUSTOM_BG = '#ffcc00';
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(800);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after-upload has photo.jpg=${afterUpload.includes('photo.jpg')}`);
  t.assert(/photo\.jpg/i.test(afterUpload), 'uploaded photo.jpg shown in UI');

  try { await t.fill('mode', 'fit'); } catch (e) {
    t.note(`t.fill mode fallback: ${e.message}`);
    await t.page.locator('select[name="mode"]').first().selectOption('fit');
  }
  try {
    await t.page.locator('input[name="background"], input[type="color"]').first().fill(CUSTOM_BG);
    t.note('set background via color fill');
  } catch (e) {
    t.note(`bg fill failed, trying evaluate: ${e.message}`);
    try {
      await t.page.locator('input[name="background"]').first().evaluate((el, v) => {
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, CUSTOM_BG);
    } catch (e2) { t.note(`bg evaluate failed: ${e2.message}`); }
  }
  const settingsNow = await t.page.evaluate(() => ({
    mode: document.querySelector('select[name="mode"]')?.value || '',
    background: document.querySelector('input[type="color"]')?.value || '',
  }));
  t.note(`settings now: ${JSON.stringify(settingsNow)}`);
  t.assert(settingsNow.mode === 'fit', `mode set to custom fit (got ${settingsNow.mode})`);
  t.assert((settingsNow.background || '').toLowerCase() === CUSTOM_BG.toLowerCase(), `custom background set (got ${settingsNow.background})`);

  // Run like a customer
  await t.clickButton(/Youtube Banner Image/i);
  t.note('clicked Youtube Banner Image');

  // Poll until output reflects OUR custom input: 320x200 -> 2560x1440 (fit)
  let out = '';
  let err = '';
  let bodyAfter = '';
  const started = Date.now();
  while (Date.now() - started < 60000) {
    out = await t.outputText().catch(() => '');
    err = await t.errorText().catch(() => '');
    bodyAfter = await t.page.locator('body').innerText().catch(() => '');
    if (err) break;
    if (/2560\s*[×x]\s*1440/.test(out) && /\(fit\)/.test(out)) break;
    if (/2560\s*[×x]\s*1440/.test(bodyAfter) && /\(fit\)/.test(bodyAfter) && /320\s*[×x]\s*200/.test(bodyAfter) && out) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`outputHook: ${out.slice(0, 600)}`);
  t.note(`error: ${err}`);
  const combined = `${out}\n${bodyAfter}`;
  t.assert(!err, `no tool error (err=${err})`);
  t.assert(/2560\s*[×x]\s*1440/.test(combined), `output mentions target 2560x1440`);
  t.assert(/\(fit\)/.test(combined), `output mentions custom mode (fit)`);
  t.assert(/320\s*[×x]\s*200/.test(combined), `output mentions source 320x200 from photo.jpg`);
  t.assert(/YouTube banner/i.test(combined), 'output labels YouTube banner');

  // Semantic pixel check: preview should be 2560x1440 with yellow fit bars
  // photo.jpg 320x200 fit into 2560x1440 -> scale min(8, 7.2)=7.2 => 2304x1440, bars ~128px each side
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
    let yellow = 0, checked = 0;
    const points = [[2, 2], [w - 3, 2], [2, hgt - 3], [w - 3, hgt - 3]];
    for (const [x, y] of points) { if (x >= 0 && y >= 0 && x < w && y < hgt) { checked++; if (isYellow(x, y)) yellow++; } }
    return { count: imgs.length, w, h: hgt, yellowCorners: yellow, checked };
  }).catch((e) => ({ count: -1, w: 0, h: 0, yellowCorners: 0, error: String(e) }));
  t.note(`pixel check: ${JSON.stringify(pix)}`);
  t.assert(pix && pix.w === 2560 && pix.h === 1440, `result preview dimensions 2560x1440 (got ${pix && pix.w}x${pix && pix.h})`);
  t.assert(pix && pix.yellowCorners >= 3, `yellow fit background bars at corners from custom bg #ffcc00 (yellow=${pix && pix.yellowCorners}/${pix && pix.checked})`);

  const clicked = await t.clickDownloadLink(/Download/i);
  t.note(`clickDownloadLink: ${clicked}`);
  t.assert(clicked, 'download link present and clickable');

  for (let i = 0; i < 20 && (!t.downloads || t.downloads.length === 0); i++) {
    await t.page.waitForTimeout(500);
  }
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, `download captured: ${JSON.stringify(dl)}`);
  t.assert(dl.some((d) => d.bytes > 1000), `download non-empty >1000 bytes: ${JSON.stringify(dl)}`);
  t.assert(dl.some((d) => d.magic === 'png'), `download magic png: ${JSON.stringify(dl.map((d) => d.magic))}`);
  t.assert(dl.some((d) => /2560x1440\.png$/i.test(d.name)), `download filename ends 2560x1440.png: ${JSON.stringify(dl.map((d) => d.name))}`);
  t.assert(dl.some((d) => /photo-2560x1440\.png$/i.test(d.name)), `download is photo-2560x1440.png (custom stem): ${JSON.stringify(dl.map((d) => d.name))}`);

  const targetName = dl.find((d) => /photo-2560x1440\.png$/i.test(d.name))?.name || dl[0]?.name;
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'youtube-banner-image', targetName || '');
  try {
    const buf = fs.readFileSync(dlPath);
    const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    t.assert(isPng, `file has PNG magic at ${dlPath} bytes=${buf.length}`);
    const ihdrType = buf.subarray(12, 16).toString('ascii');
    const w = buf.readUInt32BE(16);
    const hgt = buf.readUInt32BE(20);
    t.note(`png ihdr type=${ihdrType} w=${w} h=${hgt} bytes=${buf.length}`);
    t.assert(ihdrType === 'IHDR', `first chunk IHDR (got ${ihdrType})`);
    t.assert(w === 2560, `PNG width ==2560 (got ${w})`);
    t.assert(hgt === 1440, `PNG height ==1440 (got ${hgt})`);
  } catch (e) {
    t.note(`png read failed ${dlPath}: ${e.message}`);
    t.assert(false, `could read downloaded PNG at ${dlPath}: ${e.message}`);
  }
}
