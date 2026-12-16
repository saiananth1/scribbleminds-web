import fs from 'node:fs';
import path from 'node:path';

function pngDims(buf) {
  if (!buf || buf.length < 24) return null;
  if (!(buf[0] === 0x89 && buf[1] === 0x50)) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

export default async function run(t) {
  await t.goto();
  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/color blindness simulator/i.test(heading), `heading mentions Color Blindness Simulator: ${heading}`);

  // Controls a customer sees: file upload, vision-type select, primary action button
  const hasFile = await t.page.locator('input[type="file"]').count();
  const hasType = await t.page.locator('[name="type"]').count();
  const hasRun = await t.page.getByRole('button', { name: /color blindness simulator/i }).count();
  t.assert(hasFile > 0, 'file upload present');
  t.assert(hasType > 0, 'vision-type field [name=type] present');
  t.assert(hasRun > 0, '"Color Blindness Simulator" button present');

  const typeOptions = await t.page.evaluate(() => {
    const el = document.querySelector('[name="type"]');
    return el ? [...el.options].map((o) => o.value) : [];
  }).catch(() => []);
  t.note(`type options: ${JSON.stringify(typeOptions)}`);
  t.assert(
    ['protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'].every((v) => typeOptions.includes(v)),
    `type select offers protanopia/deuteranopia/tritanopia/achromatopsia (got ${JSON.stringify(typeOptions)})`
  );

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/color vision|see images/i.test(bodyText), 'page mentions seeing images / color vision deficiencies');

  // PRIMARY real use case with OWN input: upload sample2.png (300x220 orange-red
  // gradient, distinct from the blue sample.png) and choose protanopia
  // (default is deuteranopia, so output filename/meta proves OUR choice ran).
  const FIXTURE = 'sample2.png';
  const TYPE = 'protanopia';
  const EXPECTED_FILE = 'sample2-protanopia.png';
  try {
    const src = fs.readFileSync(path.join(t.fixtures, FIXTURE));
    t.assert(src[0] === 0x89 && src[1] === 0x50, 'fixture sample2.png is PNG');
    t.note(`fixture ${FIXTURE} ${src.length} bytes dims ${src.readUInt32BE(16)}x${src.readUInt32BE(20)}`);
    t.assert(src.readUInt32BE(16) === 300 && src.readUInt32BE(20) === 220, 'fixture is 300x220');
  } catch (e) {
    t.note(`fixture read: ${String(e).slice(0, 200)}`);
  }

  await t.uploadFirst([FIXTURE]);
  await t.page.waitForTimeout(600);
  const uploadedName = await t.page.evaluate(() => {
    const el = document.querySelector('input[type="file"]');
    return el && el.files && el.files[0] ? el.files[0].name : '';
  }).catch(() => '');
  const fileLabel = (await t.page.locator('[data-wb-file-label]').first().textContent().catch(() => '')) || '';
  t.note(`uploadedName=${uploadedName} fileLabel=${fileLabel}`);
  t.assert(uploadedName === FIXTURE || /sample2\.png/.test(fileLabel), `upload registered sample2.png (input=${uploadedName} label=${fileLabel})`);

  try { await t.fill('type', TYPE); } catch (e) { t.note(`t.fill type failed, falling back: ${e.message}`); await t.page.locator('[name="type"]').first().selectOption(TYPE); }
  const typeVal = await t.page.evaluate(() => document.querySelector('[name="type"]')?.value || '').catch(() => '');
  t.note(`type value after fill: ${typeVal}`);
  t.assert(typeVal === TYPE, `type select set to protanopia (got ${typeVal})`);

  // Run the way a customer would
  await t.clickButton(/Color Blindness Simulator/);

  // Poll until output reflects OUR custom input (sample2 + protanopia), not placeholder/sample.
  let settledKind = 'timeout';
  let metaNow = '';
  let dlNameNow = '';
  for (let i = 0; i < 60; i++) {
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { settledKind = 'error'; t.note(`error: ${errNow}`); break; }
    metaNow = (await t.page.locator('[data-wb-meta]').textContent().catch(() => '')) || '';
    const info = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      const dl = anchors.find((a) => /sample2-protanopia\.png/i.test(a.textContent || '') || /sample2-protanopia\.png/i.test(a.getAttribute('download') || ''));
      const anyDl = anchors.find((a) => /download/i.test(a.textContent || '') && a.hasAttribute('download'));
      return {
        dlText: dl ? (dl.textContent || '').trim() : '',
        dlAttr: dl ? (dl.getAttribute('download') || '') : '',
        anyDlAttr: anyDl ? (anyDl.getAttribute('download') || '') : '',
        anyDlText: anyDl ? (anyDl.textContent || '').trim() : '',
      };
    }).catch(() => ({}));
    dlNameNow = info.dlAttr || info.anyDlAttr || '';
    t.note(`poll ${i}: meta=${metaNow} dl=${JSON.stringify(info)}`);
    if (/sample2-protanopia\.png/.test(metaNow) || /sample2-protanopia\.png/i.test(dlNameNow)) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settledKind=${settledKind} meta=${metaNow} dlName=${dlNameNow}`);
  if (settledKind === 'error') {
    const err = await t.errorText().catch(() => '');
    t.assert(false, `tool error: ${err}`);
    return;
  }
  t.assert(settledKind === 'output', 'run produced output reflecting custom sample2/protanopia input (meta/download poll)');
  t.assert(/sample2-protanopia\.png\s*\(300 × 220\)/.test(metaNow) || /sample2-protanopia\.png/i.test(dlNameNow), `meta/download names sample2-protanopia.png at 300x220 (meta=${metaNow} dl=${dlNameNow})`);

  const previewCount = await t.page.locator('[data-wb-output] img').count().catch(() => 0);
  t.assert(previewCount > 0, 'simulated preview image rendered in output');

  // Download verification
  const clicked = await t.clickDownloadLink(/sample2-protanopia\.png/i).catch(() => false) || await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(800);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured via clickDownloadLink+saveDownloads');
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 1000, `download non-empty >1000 bytes (${d.name} ${d.bytes})`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
    t.assert(d.name === EXPECTED_FILE, `download filename is sample2-protanopia.png (got ${d.name})`);

    try {
      const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'color-blindness-simulator', d.name);
      const buf = fs.readFileSync(dlPath);
      const dims = pngDims(buf);
      t.note(`download PNG dims: ${JSON.stringify(dims)} bytes=${buf.length}`);
      t.assert(!!dims && dims.w === 300 && dims.h === 220, `download dimensions preserved 300x220 (got ${dims && dims.w}x${dims && dims.h})`);

      // Semantic pixel check: decode original fixture and downloaded PNG in-page,
      // apply the protanopia matrix [0.567,0.433,0, 0.558,0.442,0, 0,0.242,0.758]
      // to the original pixel and compare with the downloaded pixel.
      const srcBuf = fs.readFileSync(path.join(t.fixtures, FIXTURE));
      const pixelCheck = await t.page.evaluate(async ([origB64, outB64]) => {
        const load = async (b64) => {
          const img = new Image();
          img.src = `data:image/png;base64,${b64}`;
          await img.decode();
          const c = document.createElement('canvas');
          c.width = img.naturalWidth; c.height = img.naturalHeight;
          const ctx = c.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0);
          return { ctx, w: c.width, h: c.height };
        };
        const orig = await load(origB64);
        const out = await load(outB64);
        const px = (ctx, x, y) => { const d = ctx.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]]; };
        // sample several non-text points: corners/mid edges away from white text & amber circle
        const pts = [[5, 5], [290, 5], [5, 210], [150, 100], [295, 110]];
        return {
          w: out.w, h: out.h,
          origW: orig.w, origH: orig.h,
          samples: pts.map(([x, y]) => ({ x, y, orig: px(orig.ctx, x, y), out: px(out.ctx, x, y) })),
        };
      }, [srcBuf.toString('base64'), buf.toString('base64')]).catch((e) => ({ error: String(e).slice(0, 300) }));
      t.note(`pixelCheck: ${JSON.stringify(pixelCheck)}`);
      if (pixelCheck && pixelCheck.samples) {
        t.assert(pixelCheck.w === 300 && pixelCheck.h === 220, `pixelCheck dims 300x220 (got ${pixelCheck.w}x${pixelCheck.h})`);
        const M = [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758];
        let allClose = true;
        let anyChanged = false;
        for (const s of pixelCheck.samples) {
          const [r, g, b] = s.orig;
          const exp = [
            Math.round(M[0] * r + M[1] * g + M[2] * b),
            Math.round(M[3] * r + M[4] * g + M[5] * b),
            Math.round(M[6] * r + M[7] * g + M[8] * b),
          ];
          const close = s.out.every((v, i) => Math.abs(v - exp[i]) <= 3);
          const changed = s.out.some((v, i) => Math.abs(v - s.orig[i]) > 3);
          if (changed) anyChanged = true;
          if (!close) allClose = false;
          t.note(`sample (${s.x},${s.y}) orig=${JSON.stringify(s.orig)} expectedProtanopia=${JSON.stringify(exp)} got=${JSON.stringify(s.out)} close=${close}`);
        }
        t.assert(allClose, 'every sampled downloaded pixel matches protanopia matrix applied to original (tol 3)');
        t.assert(anyChanged, 'simulated pixels actually differ from original (color shift applied, not passthrough)');
      } else {
        t.assert(false, `pixel check ran (got ${JSON.stringify(pixelCheck)})`);
      }
    } catch (e) {
      t.assert(false, `download semantic check failed: ${String(e).slice(0, 200)}`);
    }
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);
}
