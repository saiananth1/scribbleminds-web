import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading=${heading}`);
  t.assert(/image effects/i.test(heading), `heading mentions Image Effects: "${heading}"`);

  const controls = await t.page.evaluate(() => {
    const file = document.querySelector('input[type="file"]');
    const effectSel = document.querySelector('select[name="effect"]');
    const opts = effectSel ? [...effectSel.options].map((o) => o.value) : [];
    const colors = [...document.querySelectorAll('input[type="color"]')].map((el) => el.name || el.id);
    const nums = [...document.querySelectorAll('input[type="number"]')].map((el) => el.name || el.id);
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    return { hasFile: !!file, opts, effectValue: effectSel ? effectSel.value : '', colors, nums, btns };
  }).catch((e) => ({ hasFile: false, opts: [], colors: [], nums: [], btns: [], err: String(e) }));
  t.note(`controls=${JSON.stringify(controls)}`);
  t.assert(controls.hasFile, 'file upload input present');
  t.assert(controls.opts.includes('duotone') && controls.opts.includes('posterize') && controls.opts.includes('invert') && controls.opts.includes('grayscale'),
    `effect select offers duotone/posterize/invert/grayscale (got ${controls.opts.join(',')})`);
  t.assert(controls.colors.includes('color') && controls.colors.includes('color2'),
    `two colour inputs present name=color,color2 (got ${controls.colors.join(',')})`);
  t.assert(controls.nums.includes('levels') && controls.nums.includes('strength'),
    `numeric effect params present levels/strength (got ${controls.nums.join(',')})`);
  t.assert(controls.btns.some((b) => /^image effects$/i.test(b)), `primary "Image Effects" button present: ${controls.btns.join('|')}`);

  const bodyText0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/choose file/i.test(bodyText0), 'page shows Choose file control');
  t.assert(/effect/i.test(bodyText0), 'page labels Effect control');

  // PRIMARY real use case with OWN realistic input (not Try sample):
  // upload photo.jpg and apply a custom duotone: bright areas -> deep purple
  // #4a0072 (Color, defaults #2251ff), dark/blue areas -> warm yellow
  // #ffd166 (Second color, defaults #f8fafc).
  const COLOR = '#4a0072';   // lum=1 endpoint in the tool's formula
  const COLOR2 = '#ffd166';  // lum=0 endpoint
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(800);

  await t.fill('effect', 'duotone');
  const effectVal = await t.page.locator('select[name="effect"]').first().inputValue().catch(() => '');
  t.assert(effectVal === 'duotone', `effect set to custom duotone (got "${effectVal}")`);

  for (const [name, value] of [['color', COLOR], ['color2', COLOR2]]) {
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
  const chosen = await t.page.evaluate(() => ({
    color: (document.querySelector('input[name="color"]')?.value || '').toLowerCase(),
    color2: (document.querySelector('input[name="color2"]')?.value || '').toLowerCase(),
  })).catch(() => ({}));
  t.note(`chosen colors=${JSON.stringify(chosen)}`);
  t.assert(chosen.color === COLOR, `Color set to custom ${COLOR} (got ${chosen.color}, default was #2251ff)`);
  t.assert(chosen.color2 === COLOR2, `Second color set to custom ${COLOR2} (got ${chosen.color2}, default was #f8fafc)`);

  // Run the tool the way a customer would.
  try {
    await t.clickButton(/Image Effects/);
  } catch (e) {
    t.note(`normal click blocked (${String(e).slice(0, 160)}), force-clicking run button`);
    await t.page.locator('button[data-run], [data-wb-run]').first().click({ force: true, timeout: 10000 });
  }

  // Poll ourselves: [data-wb-output] starts with placeholder text, so
  // waitSettled() can false-positive. Wait for output reflecting OUR input:
  // meta "photo-duotone.png (320 × 200)." plus a blob download link.
  let hasResult = false;
  let lastCombined = '';
  for (let i = 0; i < 60 && !hasResult; i++) {
    lastCombined = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const meta = (document.querySelector('[data-wb-meta]')?.textContent || '').trim();
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      const processing = /processing locally/i.test(document.body.innerText || '');
      return `${meta}\n${out ? out.textContent || '' : ''}\ndl=${hasDl} processing=${processing}`;
    }).catch(() => '');
    if (/photo-duotone\.png\s*\(320\s*×\s*200\)/i.test(lastCombined) && /dl=true/.test(lastCombined)) hasResult = true;
    else if (!hasResult) await t.page.waitForTimeout(500);
  }
  t.note(`poll result=${hasResult} combined=${lastCombined.slice(0, 400).replace(/\s+/g, ' ')}`);
  const errText = await t.errorText();
  t.assert(!errText, `no tool error after Image Effects${errText ? `: ${errText}` : ''}`);
  t.assert(hasResult, 'output reflects custom input: meta "photo-duotone.png (320 × 200)" with download link');
  if (!hasResult) return;

  // Download verification.
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink=${clicked}`);
  await t.page.waitForTimeout(600);
  const saved = await t.saveDownloads();
  t.note(`downloads=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0 && clicked, 'download captured via clickDownloadLink+saveDownloads');
  if (!saved.length) return;
  const dl = saved[0];
  t.assert(dl.bytes > 500, `download non-empty (${dl.bytes} bytes)`);
  t.assert(dl.magic === 'png', `download magic is png (got ${dl.magic})`);
  t.assert(/photo-duotone\.png$/i.test(dl.name), `download name is photo-duotone.png derived from photo.jpg (got ${dl.name})`);

  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'image-effects', dl.name);
  t.assert(fs.existsSync(dlPath), `downloaded file exists on disk: ${dlPath}`);
  if (!fs.existsSync(dlPath)) return;
  const outBuf = fs.readFileSync(dlPath);
  t.assert(outBuf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a', 'download has PNG signature');
  t.assert(outBuf.readUInt32BE(16) === 320 && outBuf.readUInt32BE(20) === 200,
    `PNG IHDR dimensions preserved 320x200 (got ${outBuf.readUInt32BE(16)}x${outBuf.readUInt32BE(20)})`);

  // Semantic pixel verification against the duotone formula, in-browser:
  // expected = COLOR2 + (COLOR-COLOR2) * luminance(original)/255 per pixel.
  // White "Photo Sample" text (lum~1) must land on custom COLOR #4a0072.
  const outB64 = outBuf.toString('base64');
  const origB64 = fs.readFileSync(path.join(t.fixtures, 'photo.jpg')).toString('base64');
  const metrics = await t.page.evaluate(async ([origB64, outB64, c1h, c2h]) => {
    const parse = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const C1 = parse(c1h), C2 = parse(c2h);
    async function load(b64, mime) {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: mime });
      const bmp = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bmp.width; canvas.height = bmp.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bmp, 0, 0);
      return { w: bmp.width, h: bmp.height, data: ctx.getImageData(0, 0, bmp.width, bmp.height).data };
    }
    const orig = await load(origB64, 'image/jpeg');
    const out = await load(outB64, 'image/png');
    let errSum = 0, errN = 0, maxErr = 0, within2 = 0, hitsColor = 0, total = 0, origDiffSum = 0;
    for (let i = 0; i < out.data.length; i += 4) {
      const lum = (orig.data[i] * 0.299 + orig.data[i + 1] * 0.587 + orig.data[i + 2] * 0.114) / 255;
      const er = Math.abs(out.data[i] - (C2[0] + (C1[0] - C2[0]) * lum));
      const eg = Math.abs(out.data[i + 1] - (C2[1] + (C1[1] - C2[1]) * lum));
      const eb = Math.abs(out.data[i + 2] - (C2[2] + (C1[2] - C2[2]) * lum));
      const m = Math.max(er, eg, eb);
      errSum += er + eg + eb; errN += 3;
      if (m > maxErr) maxErr = m;
      if (m <= 2) within2++;
      total++;
      if (Math.abs(out.data[i] - C1[0]) <= 2 && Math.abs(out.data[i + 1] - C1[1]) <= 2 && Math.abs(out.data[i + 2] - C1[2]) <= 2) hitsColor++;
      origDiffSum += Math.abs(out.data[i] - orig.data[i]) + Math.abs(out.data[i + 1] - orig.data[i + 1]) + Math.abs(out.data[i + 2] - orig.data[i + 2]);
    }
    return {
      origW: orig.w, origH: orig.h, outW: out.w, outH: out.h,
      meanErr: errSum / Math.max(1, errN), maxErr, within2Frac: within2 / Math.max(1, total),
      hitsColor, total, meanOrigDiff: origDiffSum / Math.max(1, total * 3),
    };
  }, [origB64, outB64, COLOR, COLOR2]).catch((e) => ({ error: String(e).slice(0, 300) }));
  t.note(`pixelMetrics=${JSON.stringify(metrics)}`);
  t.assert(!metrics.error, `downloaded pixel check ran (${metrics.error || 'ok'})`);
  if (!metrics.error) {
    t.assert(metrics.outW === 320 && metrics.outH === 200, `decoded output preserved 320x200 (got ${metrics.outW}x${metrics.outH})`);
    t.assert(metrics.meanErr < 2, `mean per-channel error vs custom duotone formula <2 (got ${metrics.meanErr.toFixed(3)})`);
    t.assert(metrics.within2Frac > 0.95, `>95% pixels within 2 of expected custom duotone value (got ${(metrics.within2Frac * 100).toFixed(1)}%)`);
    t.assert(metrics.hitsColor > 50, `bright/white-text pixels map to custom Color ${COLOR} (hits=${metrics.hitsColor})`);
    t.assert(metrics.meanOrigDiff > 20, `output actually transformed vs original photo (mean channel diff=${metrics.meanOrigDiff.toFixed(1)})`);
  }
}
