import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/mesh gradient generator/i.test(heading || ''), `heading is Mesh Gradient Generator (got: ${heading})`);

  const bodyText = async () => {
    try { return await t.page.locator('body').innerText(); } catch { return ''; }
  };
  const body = await bodyText();
  t.assert(/Color/i.test(body), 'Color control/label visible');
  t.assert(/Second color/i.test(body), 'Second color control/label visible');
  t.assert(/\bWidth\b/i.test(body), 'Width control/label visible');
  t.assert(/\bHeight\b/i.test(body), 'Height control/label visible');
  t.assert(/\bSeed\b/i.test(body), 'Seed control/label visible');

  const colorCount = await t.page.locator('input[type="color"]').count().catch(() => 0);
  t.assert(colorCount >= 2, `at least 2 color inputs present (count=${colorCount})`);
  const widthCount = await t.page.locator('input[name="width"]').count().catch(() => 0);
  t.assert(widthCount > 0, `width input present (count=${widthCount})`);
  const heightCount = await t.page.locator('input[name="height"]').count().catch(() => 0);
  t.assert(heightCount > 0, `height input present (count=${heightCount})`);
  const seedCount = await t.page.locator('input[name="seed"]').count().catch(() => 0);
  t.assert(seedCount > 0, `seed input present (count=${seedCount})`);
  const btnCount = await t.page.getByRole('button', { name: /Mesh Gradient Generator/i }).count().catch(() => 0);
  t.note(`primary button count=${btnCount}`);
  // liveRun tools may or may not show the action button; if present we click it below

  async function setColor(name, value) {
    try { await t.fill(name, value); } catch (e) { t.note(`fill color ${name} failed: ${String(e).slice(0, 200)}`); }
    let cur = '';
    try { cur = await t.page.locator(`input[name="${name}"]`).first().inputValue(); } catch {}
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
    }
    t.note(`color ${name} = ${cur}`);
    return cur;
  }

  // PRIMARY real use case: custom vivid mesh, NOT defaults (1920x1080, seed 3, #2251ff/#00a9f4)
  // 800x600 hero/OG-style backdrop, hot pink -> cyan, seed 7
  const c1 = await setColor('color', '#ff2e88');
  t.assert((c1 || '').toLowerCase() === '#ff2e88', `color set to #ff2e88 (got ${c1})`);
  const c2 = await setColor('color2', '#00c2ff');
  t.assert((c2 || '').toLowerCase() === '#00c2ff', `second color set to #00c2ff (got ${c2})`);

  await t.fill('width', '800');
  await t.fill('height', '600');
  await t.fill('seed', '7');

  const vals = await t.page.evaluate(() => {
    const get = (n) => document.querySelector(`input[name="${n}"]`)?.value || '';
    return { color: get('color'), color2: get('color2'), width: get('width'), height: get('height'), seed: get('seed') };
  }).catch(() => ({}));
  t.note(`custom values: ${JSON.stringify(vals)}`);
  t.assert(vals.width === '800', `width set to 800 (got ${vals.width})`);
  t.assert(vals.height === '600', `height set to 600 (got ${vals.height})`);
  t.assert(vals.seed === '7', `seed set to 7 (got ${vals.seed})`);
  t.assert((vals.color || '').toLowerCase() === '#ff2e88', `color input retained #ff2e88 (got ${vals.color})`);
  t.assert((vals.color2 || '').toLowerCase() === '#00c2ff', `second color input retained #00c2ff (got ${vals.color2})`);

  // Run the way a customer would: click primary action if present (live tools update instantly)
  if (btnCount > 0) {
    try { await t.clickButton(/Mesh Gradient Generator/i); t.note('clicked primary Mesh Gradient Generator button'); }
    catch (e) { t.note(`primary button click failed (may be live-only): ${String(e).slice(0, 250)}`); }
  }

  // Poll until output reflects OUR custom input (avoid false-positive on default 1920x1080 placeholder)
  let customReady = false;
  let lastOutput = '';
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    const out = await t.outputText().catch(() => '');
    lastOutput = out || '';
    const txt = `${out}\n${await bodyText()}`;
    const has800Link = await t.page.getByRole('link', { name: /Download background-800x600\.png/i }).count().catch(() => 0);
    const dims = await t.page.evaluate(() => {
      const imgs = [...document.querySelectorAll('[data-wb-output] img')];
      return imgs.map((im) => ({ naturalWidth: im.naturalWidth, naturalHeight: im.naturalHeight }));
    }).catch(() => []);
    const previewOk = dims.some((d) => d.naturalWidth === 800 && d.naturalHeight === 600);
    t.note(`poll: output="${(out || '').slice(0, 120)}" link800=${has800Link} preview=${JSON.stringify(dims)}`);
    if (/800\s*[×x]\s*600/i.test(txt) && (has800Link > 0 || previewOk)) { customReady = true; break; }
    if (has800Link > 0 && previewOk) { customReady = true; break; }
    await t.page.waitForTimeout(800);
  }
  t.assert(customReady, 'output/preview/link reflects custom 800x600 (not default 1920x1080)');
  t.assert(/800\s*[×x]\s*600/i.test(lastOutput) || /800\s*[×x]\s*600/i.test(await bodyText()), `output meta contains 800 × 600 (output: ${lastOutput.slice(0, 200)})`);

  const settled = await t.waitSettled(8000).catch(() => ({ kind: 'unknown' }));
  t.note(`settled: ${settled.kind} output=${(settled.output || '').slice(0, 200)}`);
  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error displayed${err ? `: ${err}` : ''}`);

  // Preview should be a blended mesh (many distinct sampled colors), not a solid fill
  const colorStats = await t.page.evaluate(() => {
    const imgs = [...document.querySelectorAll('[data-wb-output] img')];
    if (!imgs.length) return null;
    const im = imgs[0];
    const canvas = document.createElement('canvas');
    canvas.width = im.naturalWidth || 800; canvas.height = im.naturalHeight || 600;
    const ctx = canvas.getContext('2d');
    try { ctx.drawImage(im, 0, 0); } catch { return null; }
    const seen = new Set();
    for (let y = 0; y < canvas.height; y += 40) {
      for (let x = 0; x < canvas.width; x += 40) {
        const d = ctx.getImageData(x, y, 1, 1).data;
        seen.add(`${d[0]},${d[1]},${d[2]}`);
      }
    }
    return { distinct: seen.size, naturalWidth: im.naturalWidth, naturalHeight: im.naturalHeight };
  }).catch(() => null);
  t.note(`preview colorStats: ${JSON.stringify(colorStats)}`);
  if (colorStats) {
    t.assert(colorStats.naturalWidth === 800 && colorStats.naturalHeight === 600, `preview image is 800x600 (got ${colorStats.naturalWidth}x${colorStats.naturalHeight})`);
    t.assert(colorStats.distinct >= 4, `preview is blended mesh with >=4 distinct sampled colors (got ${colorStats.distinct})`);
  } else {
    t.note('no preview img canvas sampling available; relying on download IHDR check');
  }

  const clicked = await t.clickDownloadLink(/Download background-800x600\.png/i);
  t.assert(clicked, 'clicked Download background-800x600.png link');

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured');
  const match = saved.find((d) => /background-800x600\.png/i.test(d.name || '')) || saved[saved.length - 1];
  t.assert(!!match, 'download entry exists');
  if (match) {
    t.assert(match.bytes > 0, `download non-empty (${match.name}, ${match.bytes} bytes)`);
    t.assert(match.magic === 'png', `download magic is png (got ${match.magic})`);
    t.assert(/background-800x600\.png/i.test(match.name || ''), `filename is background-800x600.png (got ${match.name})`);
    try {
      const filePath = path.join(process.cwd(), '.scratch', 'downloads', 'mesh-gradient-generator', match.name);
      const buf = fs.readFileSync(filePath);
      const isPngSig = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      const ihdrType = buf.subarray(12, 16).toString();
      const ihdrW = buf.readUInt32BE(16);
      const ihdrH = buf.readUInt32BE(20);
      t.note(`PNG sig=${isPngSig} IHDR=${ihdrType} ${ihdrW}x${ihdrH} bytes=${buf.length}`);
      t.assert(isPngSig && ihdrType === 'IHDR', 'saved file has PNG signature and IHDR chunk');
      t.assert(ihdrW === 800 && ihdrH === 600, `PNG IHDR dimensions are 800x600 (got ${ihdrW}x${ihdrH})`);
      t.assert(buf.length > 5000, `PNG plausibly contains blended gradient content (>5k bytes, got ${buf.length})`);
    } catch (e) {
      t.note(`IHDR check error: ${String(e).slice(0, 300)}`);
      t.assert(false, `could read saved PNG for IHDR check: ${String(e).slice(0, 200)}`);
    }
  }
}
