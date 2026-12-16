export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.assert(/duotone/i.test(heading), `heading mentions Duotone: "${heading.trim()}"`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/shadow color/i.test(bodyText), 'Shadow color control label present');
  t.assert(/highlight color/i.test(bodyText), 'Highlight color control label present');
  t.assert(/choose image/i.test(bodyText), 'Choose image file control present');

  const controls = await t.page.evaluate(() => {
    const file = document.querySelector('input[type="file"]');
    const colors = [...document.querySelectorAll('input[type="color"]')].map((el) => ({
      name: el.name || el.id,
      value: el.value,
    }));
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim());
    return { hasFile: !!file, colors, btns };
  });
  t.note(`controls=${JSON.stringify(controls)}`);
  t.assert(controls.hasFile, 'file input exists');
  t.assert(controls.colors.some((c) => c.name === 'darkColor'), 'darkColor colour input exists');
  t.assert(controls.colors.some((c) => c.name === 'lightColor'), 'lightColor colour input exists');
  t.assert(controls.btns.some((b) => /apply duotone/i.test(b)), `Apply Duotone button present: ${controls.btns.join('|')}`);

  // PRIMARY real use case: upload a realistic photo (not just Try sample)
  // and choose our OWN brand colours: deep plum shadows -> amber highlights.
  const DARK = '#1b1035';
  const LIGHT = '#ffb347';
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(600);

  // Set colour pickers the way the harness/customer would; fall back to
  // native value+events if Playwright fill() refuses a colour input.
  for (const [name, value] of [['darkColor', DARK], ['lightColor', LIGHT]]) {
    try { await t.fill(name, value); } catch (e) { t.note(`fill ${name} failed: ${e.message}`); }
    const current = await t.page.evaluate((n) => {
      const el = document.querySelector(`input[name="${n}"], input[id="${n}"]`);
      return el ? el.value : '';
    }, name);
    if (current.toLowerCase() !== value.toLowerCase()) {
      await t.page.evaluate(([n, v]) => {
        const el = document.querySelector(`input[name="${n}"], input[id="${n}"]`);
        if (el) {
          el.value = v;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }, [name, value]);
      await t.page.waitForTimeout(200);
    }
  }

  const colorValues = await t.page.evaluate(() => {
    const get = (n) => {
      const el = document.querySelector(`input[name="${n}"], input[id="${n}"]`);
      return el ? (el.value || '').toLowerCase() : '';
    };
    return { dark: get('darkColor'), light: get('lightColor') };
  });
  t.note(`chosen colours=${JSON.stringify(colorValues)}`);
  t.assert(colorValues.dark === DARK, `shadow colour set to custom ${DARK} (got ${colorValues.dark})`);
  t.assert(colorValues.light === LIGHT, `highlight colour set to custom ${LIGHT} (got ${colorValues.light})`);

  // Run the tool the way a customer would.
  await t.clickButton(/apply duotone/i);
  // NOTE: harness waitSettled() returns instantly on the placeholder output
  // text, so poll ourselves for the real result (download link / result img,
  // and "Processing locally..." gone), up to 30s.
  let hasResult = false;
  let lastState = '';
  for (let i = 0; i < 60 && !hasResult; i++) {
    const state = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const body = document.body.innerText || '';
      const hasImg = !!out?.querySelector('img');
      const hasDl = [...document.querySelectorAll('a')].some(
        (a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      const processing = /processing locally/i.test(body);
      return { hasImg, hasDl, processing, outText: out ? (out.textContent || '').trim().slice(0, 160) : '' };
    }).catch(() => ({ hasImg: false, hasDl: false, processing: true, outText: '' }));
    lastState = JSON.stringify(state);
    if ((state.hasImg || state.hasDl) && !state.processing) hasResult = true;
    else if (state.hasDl && !/enter input/i.test(state.outText)) hasResult = true;
    if (!hasResult) await t.page.waitForTimeout(500);
  }
  t.note(`poll result=${hasResult} lastState=${lastState}`);
  const settled = { kind: hasResult ? 'output' : 'timeout' };
  const errText = await t.errorText();
  t.assert(!errText, `no tool error after Apply Duotone${errText ? `: ${errText}` : ''}`);
  t.assert(hasResult, 'result preview / download appears after Apply Duotone');

  const outputText = await t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    return out ? (out.textContent || '').trim() : '';
  }).catch(() => '');
  t.note(`outputText=${outputText.slice(0, 200)}`);
  t.assert(/320/.test(outputText) || /processed/i.test(outputText) || hasResult,
    `output describes processed 320px photo: "${outputText.slice(0, 120)}"`);

  // Semantic pixel check: every output pixel must lie on the line between
  // our custom dark and light colours (true duotone), white text -> LIGHT.
  const pixelInfo = await t.page.evaluate(async ([darkHex, lightHex]) => {
    const parse = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const [r1, g1, b1] = parse(darkHex);
    const [r2, g2, b2] = parse(lightHex);
    const out = document.querySelector('[data-wb-output]');
    let src = out?.querySelector('img')?.src || '';
    if (!src || src.startsWith('data:')) {
      const a = [...document.querySelectorAll('a')].find((x) => (x.getAttribute('href') || '').startsWith('blob:'));
      src = a?.href || src;
    }
    if (!src) return { ok: false, reason: 'no result img/blob src' };
    const img = new Image();
    img.src = src;
    try { await img.decode(); } catch { await new Promise((r) => { img.onload = r; img.onerror = r; }); }
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let onLine = 0, total = 0, minT = 1, maxT = 0;
    const seen = new Set();
    let hitsLight = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const tt = (r - r1) / (r2 - r1);
      const pr = r1 + (r2 - r1) * tt, pg = g1 + (g2 - g1) * tt, pb = b1 + (b2 - b1) * tt;
      const err = Math.max(Math.abs(r - pr), Math.abs(g - pg), Math.abs(b - pb));
      if (err <= 2) onLine++;
      total++;
      if (tt < minT) minT = tt;
      if (tt > maxT) maxT = tt;
      seen.add(r);
      if (Math.abs(r - r2) <= 2 && Math.abs(g - g2) <= 2 && Math.abs(b - b2) <= 2) hitsLight++;
    }
    return { ok: true, w: canvas.width, h: canvas.height, total, onLine, distinctR: seen.size, minT, maxT, hitsLight };
  }, [DARK, LIGHT]).catch((e) => ({ ok: false, reason: String(e).slice(0, 300) }));

  t.note(`pixelInfo=${JSON.stringify(pixelInfo)}`);
  t.assert(pixelInfo.ok === true, `result image decodable for pixel check (${pixelInfo.reason || 'ok'})`);
  if (pixelInfo.ok) {
    t.assert(pixelInfo.w === 320 && pixelInfo.h === 200, `output size preserved 320x200 (got ${pixelInfo.w}x${pixelInfo.h})`);
    t.assert(pixelInfo.total > 0 && pixelInfo.onLine / pixelInfo.total > 0.95,
      `>95% pixels on custom dark->light line (onLine=${pixelInfo.onLine}/${pixelInfo.total})`);
    t.assert(pixelInfo.distinctR >= 5, `multiple tonal steps rendered (distinctR=${pixelInfo.distinctR})`);
    t.assert(pixelInfo.maxT - pixelInfo.minT > 0.3, `both shadow and highlight tones present (t range ${(pixelInfo.maxT - pixelInfo.minT).toFixed(2)})`);
    t.assert(pixelInfo.hitsLight > 50, `brightest areas map to custom highlight ${LIGHT} (hitsLight=${pixelInfo.hitsLight})`);
  }

  // Download verification: correct magic + non-empty + duotone filename.
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink=${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`downloads=${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, `download captured (${clicked ? 'clicked' : 'link click returned false'})`);
  if (saved.length) {
    const d = saved[saved.length - 1];
    t.assert(d.bytes > 0, `download non-empty (${d.name} ${d.bytes} bytes)`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic}, ${d.name})`);
    t.assert(/duotone/i.test(d.name), `download filename mentions duotone (${d.name})`);
  }
}
