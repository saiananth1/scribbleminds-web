import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(!!h && /Background Generator/i.test(h), `heading is Background Generator: ${h}`);

  const bodyText = async () => {
    try { return await t.page.locator('body').innerText(); } catch { return ''; }
  };
  const body0 = await bodyText();
  t.assert(/Style/i.test(body0), 'Style control/label present');
  t.assert(/Second color/i.test(body0), 'Second color control/label present');
  t.assert(/Width/i.test(body0), 'Width control/label present');
  t.assert(/Height/i.test(body0), 'Height control/label present');
  t.assert(/Angle \(deg\)/i.test(body0), 'Angle (deg) control/label present');

  t.assert(await t.page.locator('select[name="style"]').count().catch(() => 0) > 0, 'style select present');
  const colorCount = await t.page.locator('input[type="color"]').count().catch(() => 0);
  t.assert(colorCount >= 2, `at least 2 color inputs present (count=${colorCount})`);
  t.assert(await t.page.locator('input[name="color"]').count().catch(() => 0) > 0, 'color input present');
  t.assert(await t.page.locator('input[name="color2"]').count().catch(() => 0) > 0, 'color2 input present');
  t.assert(await t.page.locator('input[name="width"]').count().catch(() => 0) > 0, 'width input present');
  t.assert(await t.page.locator('input[name="height"]').count().catch(() => 0) > 0, 'height input present');
  t.assert(await t.page.locator('input[name="angle"]').count().catch(() => 0) > 0, 'angle input present');
  const btnCount = await t.page.getByRole('button', { name: /Background Generator/i }).count().catch(() => 0);
  t.assert(btnCount > 0, `Background Generator primary button present (count=${btnCount})`);

  // Helper: set a color input reliably (Playwright fill may reject type=color in some versions)
  async function setColor(name, value) {
    try {
      await t.fill(name, value);
    } catch (e) {
      t.note(`fill color ${name} failed: ${String(e).slice(0, 200)}`);
    }
    let cur = '';
    try { cur = await t.page.locator(`input[name="${name}"]`).first().inputValue(); } catch {}
    t.note(`color ${name} after fill = ${cur}`);
    if ((cur || '').toLowerCase() !== value.toLowerCase()) {
      await t.page.evaluate(([n, v]) => {
        const el = document.querySelector(`input[name="${n}"]`);
        if (el) {
          el.value = v;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }, [name, value]);
      try { cur = await t.page.locator(`input[name="${name}"]`).first().inputValue(); } catch {}
      t.note(`color ${name} after evaluate = ${cur}`);
    }
    return cur;
  }

  // PRIMARY real use case: custom radial sunset wallpaper, NOT defaults
  // (defaults: linear, #2251ff -> #00a9f4, 1920x1080, 135)
  // Custom: radial, #ff6a00 -> #ee0979, 800x600, angle 45
  // Expected: meta "Generated 800 × 600 background.",
  //           download "background-800x600.png" (PNG, IHDR 800x600),
  //           radial centre pixel = #ff6a00 (255,106,0)
  const expectMeta = 'Generated 800 \u00d7 600 background.';
  const expectFile = 'background-800x600.png';

  try { await t.fill('width', '800'); } catch (e) { t.note(`width fill failed ${String(e).slice(0, 200)}`); }
  try { await t.fill('height', '600'); } catch (e) { t.note(`height fill failed ${String(e).slice(0, 200)}`); }
  try { await t.fill('style', 'radial'); } catch (e) { t.note(`style fill failed ${String(e).slice(0, 200)}`); }
  const c1 = await setColor('color', '#ff6a00');
  t.assert((c1 || '').toLowerCase() === '#ff6a00', `color set to #ff6a00 (got ${c1})`);
  const c2 = await setColor('color2', '#ee0979');
  t.assert((c2 || '').toLowerCase() === '#ee0979', `color2 set to #ee0979 (got ${c2})`);
  try { await t.fill('angle', '45'); } catch (e) { t.note(`angle fill failed ${String(e).slice(0, 200)}`); }

  const fieldVals = await t.page.evaluate(() => {
    const get = (n) => { const el = document.querySelector(`[name="${n}"]`); return el ? String(el.value) : ''; };
    return { style: get('style'), color: get('color'), color2: get('color2'), width: get('width'), height: get('height'), angle: get('angle') };
  }).catch(() => ({}));
  t.note(`field values after fill: ${JSON.stringify(fieldVals)}`);
  t.assert(fieldVals.style === 'radial', `style set to radial (got ${fieldVals.style})`);
  t.assert(fieldVals.width === '800', `width set to 800 (got ${fieldVals.width})`);
  t.assert(fieldVals.height === '600', `height set to 600 (got ${fieldVals.height})`);
  t.assert(fieldVals.angle === '45', `angle set to 45 (got ${fieldVals.angle})`);

  // Run the way a customer would: click the primary action button
  let clickedPrimary = false;
  try {
    await t.clickButton(/Background Generator/i);
    clickedPrimary = true;
  } catch (e) {
    t.note(`click primary button failed: ${String(e).slice(0, 300)}`);
  }
  t.assert(clickedPrimary, 'clicked primary Background Generator button');

  // Poll until output reflects OUR custom input (avoid default 1920x1080 false-positive from auto-run on mount)
  let state = null;
  let foundCustom = false;
  for (let i = 0; i < 60; i++) {
    state = await t.page.evaluate(() => {
      const metaEl = document.querySelector('[data-wb-meta]');
      const meta = metaEl ? (metaEl.textContent || '') : '';
      const links = [...document.querySelectorAll('a[download]')].map((a) => `${a.textContent || ''}|${a.getAttribute('download') || ''}`);
      const img = document.querySelector('[data-wb-output] img.wb-img-preview, [data-wb-output] img');
      const imgInfo = img ? { alt: img.getAttribute('alt') || '', naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight, complete: img.complete } : null;
      return { meta, links, imgInfo };
    }).catch(() => null);
    if (state && state.meta.includes(expectMeta) && state.links.some((l) => l.includes(expectFile))) {
      foundCustom = true;
      break;
    }
    const err = await t.errorText().catch(() => '');
    if (err && i > 6) { t.note(`error seen while polling: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`polled state: ${JSON.stringify(state)}`);
  t.assert(foundCustom, `output reflects custom input: meta "${expectMeta}" + download ${expectFile}`);
  if (state) {
    t.assert(state.meta.includes(expectMeta), `meta is "${expectMeta}" (got "${state.meta}")`);
    t.assert(state.links.some((l) => l.includes(expectFile)), `download link is ${expectFile} (got ${JSON.stringify(state.links)})`);
    if (state.imgInfo) {
      t.assert(state.imgInfo.naturalWidth === 800 && state.imgInfo.naturalHeight === 600, `preview natural size 800x600 (got ${state.imgInfo.naturalWidth}x${state.imgInfo.naturalHeight})`);
    } else {
      t.assert(false, 'preview img present in output');
    }
  }

  // Semantic colour check: radial centre pixel of the preview should be custom color1 #ff6a00 = (255,106,0)
  let centre = null;
  for (let i = 0; i < 20 && !centre; i++) {
    centre = await t.page.evaluate(() => {
      const img = document.querySelector('[data-wb-output] img.wb-img-preview, [data-wb-output] img');
      if (!img || !img.complete || !img.naturalWidth) return null;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const d = ctx.getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1).data;
        return [d[0], d[1], d[2], d[3]];
      } catch (e) { return { error: String(e) }; }
    }).catch(() => null);
    if (!centre) await t.page.waitForTimeout(500);
  }
  t.note(`centre pixel: ${JSON.stringify(centre)}`);
  t.assert(Array.isArray(centre), `centre pixel sampled from preview (got ${JSON.stringify(centre)})`);
  if (Array.isArray(centre)) {
    const near = (a, b, tol) => Math.abs(a - b) <= tol;
    t.assert(near(centre[0], 255, 10) && near(centre[1], 106, 10) && near(centre[2], 0, 10),
      `centre pixel is custom #ff6a00 approx (255,106,0) (got ${centre[0]},${centre[1]},${centre[2]})`);
  }

  const settled = await t.waitSettled(15000).catch(() => ({ kind: 'unknown' }));
  t.note(`waitSettled: ${settled && settled.kind}`);

  // Download and verify semantically
  const clickedDl = await t.clickDownloadLink(new RegExp(`Download ${expectFile.replace(/\./g, '\\.')}`, 'i'));
  t.note(`download link clicked: ${clickedDl}`);
  t.assert(clickedDl, 'download link clicked');
  await t.page.waitForTimeout(800);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink/saveDownloads');
  if (dl.length > 0) {
    t.assert(dl.some((d) => d.name === expectFile), `download filename is ${expectFile}: ${dl.map((d) => d.name).join(',')}`);
    t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty');
    t.assert(dl.some((d) => d.magic === 'png'), `download magic is png: ${dl.map((d) => d.magic).join(',')}`);

    try {
      const filePath = path.join(process.cwd(), '.scratch', 'downloads', 'background-generator', expectFile);
      t.assert(fs.existsSync(filePath), `saved file exists on disk: ${filePath}`);
      if (fs.existsSync(filePath)) {
        const buf = fs.readFileSync(filePath);
        t.assert(buf.length > 500, `saved PNG non-trivial size (${buf.length} bytes)`);
        t.assert(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47, 'saved file has PNG signature');
        // IHDR width/height are big-endian uint32 at offsets 16 and 20
        const w = buf.readUInt32BE(16);
        const hgt = buf.readUInt32BE(20);
        t.note(`PNG IHDR: ${w}x${hgt}`);
        t.assert(w === 800 && hgt === 600, `PNG IHDR dimensions are custom 800x600 (got ${w}x${hgt})`);
        t.assert(buf.subarray(12, 16).toString() === 'IHDR', 'PNG first chunk is IHDR');
      }
    } catch (e) {
      t.note(`fs check failed: ${e.message}`);
      t.assert(false, `could read saved download: ${e.message}`);
    }
  }

  const errText = await t.errorText().catch(() => '');
  t.assert(!errText, `no tool error displayed${errText ? `: ${errText}` : ''}`);
  await t.screenshot().catch(() => {});
}
