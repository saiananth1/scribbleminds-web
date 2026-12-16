import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(!!h && /Social Image Maker/i.test(h), `heading is Social Image Maker: ${h}`);

  const controls = await t.page.evaluate(() => [...document.querySelectorAll('input, textarea, select, button')].map((el) => ({
    tag: el.tagName, type: el.getAttribute('type') || '', name: el.getAttribute('name') || '', id: el.id || '',
    value: (el.value || '').slice(0, 80), text: (el.textContent || '').trim().slice(0, 80),
    placeholder: el.getAttribute('placeholder') || '',
  }))).catch(() => []);
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.some((c) => c.name === 'title'), 'title field present (name=title)');
  t.assert(controls.some((c) => c.name === 'subtitle'), 'subtitle field present (name=subtitle)');
  t.assert(controls.some((c) => c.name === 'background'), 'background field present (name=background)');
  t.assert(controls.some((c) => c.name === 'foreground'), 'foreground field present (name=foreground)');
  t.assert(controls.some((c) => c.name === 'accent'), 'accent field present (name=accent)');
  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Title/i.test(bodyText), 'Title label present');
  t.assert(/Subtitle/i.test(bodyText), 'Subtitle label present');
  const btnCount = await t.page.getByRole('button', { name: /Social Image Maker/i }).count().catch(() => 0);
  t.assert(btnCount > 0, `primary Social Image Maker button present (count=${btnCount})`);

  // Custom realistic customer input — NOT defaults:
  // defaults: title "Your headline here", subtitle "Add a supporting line",
  //           bg #051c2c, fg #ffffff, accent #2251ff
  // custom:   title "Spring Launch 2026", subtitle "Handmade ceramics now open in Berlin"
  //           bg #7c2d12 (124,45,18), fg #fef08a (254,240,138), accent #0ea5e9 (14,165,233)
  const customTitle = 'Spring Launch 2026';
  const customSubtitle = 'Handmade ceramics now open in Berlin';
  const customBg = '#7c2d12';
  const customFg = '#fef08a';
  const customAccent = '#0ea5e9';

  try { await t.fill('title', customTitle); } catch (e) { t.note(`title fill failed: ${String(e).slice(0, 200)}`); }
  try { await t.fill('subtitle', customSubtitle); } catch (e) { t.note(`subtitle fill failed: ${String(e).slice(0, 200)}`); }

  async function setColor(name, value) {
    try { await t.fill(name, value); } catch (e) { t.note(`fill color ${name} failed: ${String(e).slice(0, 200)}`); }
    let cur = '';
    try { cur = await t.page.locator(`input[name="${name}"]`).first().inputValue(); } catch {}
    t.note(`color ${name} after fill = ${cur}`);
    if ((cur || '').toLowerCase() !== value.toLowerCase()) {
      await t.page.evaluate(([n, v]) => {
        const el = document.querySelector(`input[name="${n}"]`);
        if (el) {
          const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
          setter.call(el, v);
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }, [name, value]);
      try { cur = await t.page.locator(`input[name="${name}"]`).first().inputValue(); } catch {}
      t.note(`color ${name} after evaluate = ${cur}`);
    }
    return cur;
  }

  const bgVal = await setColor('background', customBg);
  const fgVal = await setColor('foreground', customFg);
  const acVal = await setColor('accent', customAccent);
  t.assert((bgVal || '').toLowerCase() === customBg, `background set to ${customBg} (got ${bgVal})`);
  t.assert((fgVal || '').toLowerCase() === customFg, `foreground set to ${customFg} (got ${fgVal})`);
  t.assert((acVal || '').toLowerCase() === customAccent, `accent set to ${customAccent} (got ${acVal})`);

  const fieldVals = await t.page.evaluate(() => {
    const get = (n) => { const el = document.querySelector(`[name="${n}"]`); return el ? String(el.value) : ''; };
    return { title: get('title'), subtitle: get('subtitle'), background: get('background'), foreground: get('foreground'), accent: get('accent') };
  }).catch(() => ({}));
  t.note(`field values after fill: ${JSON.stringify(fieldVals)}`);
  t.assert(fieldVals.title === customTitle, `title set to custom (got ${fieldVals.title})`);
  t.assert(fieldVals.subtitle === customSubtitle, `subtitle set to custom (got ${fieldVals.subtitle})`);

  // Run the way a customer would: click primary button
  let clickedPrimary = false;
  try {
    await t.clickButton(/Social Image Maker/i);
    clickedPrimary = true;
  } catch (e) {
    t.note(`click primary button failed: ${String(e).slice(0, 300)}`);
  }
  t.assert(clickedPrimary, 'clicked primary Social Image Maker button');

  // Poll until output reflects OUR custom input (avoid default auto-run false-positive).
  // Semantic signature: preview natural size 1200x630, meta text, download link,
  // AND background pixel at (10,100) == custom bg (124,45,18), accent pixel (600,7) == (14,165,233)
  const samplePixels = async () => t.page.evaluate(() => {
    const metaEl = document.querySelector('[data-wb-meta]');
    const meta = metaEl ? (metaEl.textContent || '') : '';
    const links = [...document.querySelectorAll('a[download]')].map((a) => `${a.textContent || ''}|${a.getAttribute('download') || ''}`);
    const img = document.querySelector('[data-wb-output] img.wb-img-preview, [data-wb-output] img');
    const imgInfo = img ? { naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight, complete: img.complete } : null;
    let pixels = null;
    if (img && img.complete && img.naturalWidth) {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const px = (x, y) => { const d = ctx.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2], d[3]]; };
        // count exact foreground-colour pixels in title band (y 180..460) — proves custom fg text rendered
        let fgCount = 0;
        const region = ctx.getImageData(80, 180, 1040, 280).data;
        for (let i = 0; i < region.length; i += 4) {
          if (region[i] === 254 && region[i + 1] === 240 && region[i + 2] === 138) fgCount++;
        }
        pixels = { bg: px(10, 100), accent: px(600, 7), fgCount };
      } catch (e) { pixels = { error: String(e) }; }
    }
    return { meta, links, imgInfo, pixels };
  }).catch(() => null);

  let state = null;
  let foundCustom = false;
  for (let i = 0; i < 60; i++) {
    state = await samplePixels();
    t.note(`poll ${i}: ${JSON.stringify(state)}`);
    if (state && state.imgInfo && state.imgInfo.naturalWidth === 1200 && state.imgInfo.naturalHeight === 630 && state.pixels && Array.isArray(state.pixels.bg)) {
      const near = (p, exp) => Math.abs(p[0] - exp[0]) <= 3 && Math.abs(p[1] - exp[1]) <= 3 && Math.abs(p[2] - exp[2]) <= 3;
      if (near(state.pixels.bg, [124, 45, 18]) && near(state.pixels.accent, [14, 165, 233]) && state.pixels.fgCount > 200) {
        foundCustom = true;
        break;
      }
    }
    const err = await t.errorText().catch(() => '');
    if (err && i > 8) { t.note(`error seen while polling: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(foundCustom, 'output reflects custom input: 1200x630 preview with custom bg/accent pixels and custom fg text pixels');
  if (state) {
    t.assert(/1200/.test(state.meta) && /630/.test(state.meta), `meta mentions 1200 x 630 (got "${state.meta}")`);
    t.assert(state.links.some((l) => l.includes('social-image.png')), `download link is social-image.png (got ${JSON.stringify(state.links)})`);
    t.assert(!!state.imgInfo && state.imgInfo.naturalWidth === 1200 && state.imgInfo.naturalHeight === 630, `preview natural size 1200x630 (got ${JSON.stringify(state.imgInfo)})`);
    if (state.pixels && Array.isArray(state.pixels.bg)) {
      const near = (p, exp) => Math.abs(p[0] - exp[0]) <= 3 && Math.abs(p[1] - exp[1]) <= 3 && Math.abs(p[2] - exp[2]) <= 3;
      t.assert(near(state.pixels.bg, [124, 45, 18]), `background pixel (10,100) is custom ${customBg} (124,45,18) (got ${JSON.stringify(state.pixels.bg)})`);
      t.assert(Array.isArray(state.pixels.accent) && near(state.pixels.accent, [14, 165, 233]), `accent pixel (600,7) is custom ${customAccent} (14,165,233) (got ${JSON.stringify(state.pixels.accent)})`);
      t.assert(state.pixels.fgCount > 200, `custom foreground text pixels rendered in title band (fgCount=${state.pixels.fgCount})`);
    } else {
      t.assert(false, `pixel sampling from preview succeeded (got ${JSON.stringify(state.pixels)})`);
    }
  }

  // Download and verify semantically
  const clickedDl = await t.clickDownloadLink(/Download social-image\.png/i).catch(() => false)
    || await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${clickedDl}`);
  t.assert(clickedDl, 'download link clicked');
  await t.page.waitForTimeout(800);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink/saveDownloads');
  if (dl.length > 0) {
    t.assert(dl.some((d) => d.name === 'social-image.png'), `download filename is social-image.png: ${dl.map((d) => d.name).join(',')}`);
    t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty');
    t.assert(dl.some((d) => d.magic === 'png'), `download magic is png: ${dl.map((d) => d.magic).join(',')}`);
    try {
      const filePath = path.join(process.cwd(), '.scratch', 'downloads', 'social-image-maker', 'social-image.png');
      t.assert(fs.existsSync(filePath), `saved file exists on disk: ${filePath}`);
      if (fs.existsSync(filePath)) {
        const buf = fs.readFileSync(filePath);
        t.assert(buf.length > 500, `saved PNG non-trivial size (${buf.length} bytes)`);
        t.assert(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47, 'saved file has PNG signature');
        const w = buf.readUInt32BE(16);
        const hgt = buf.readUInt32BE(20);
        t.note(`PNG IHDR: ${w}x${hgt}`);
        t.assert(w === 1200 && hgt === 630, `PNG IHDR dimensions are 1200x630 (got ${w}x${hgt})`);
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
