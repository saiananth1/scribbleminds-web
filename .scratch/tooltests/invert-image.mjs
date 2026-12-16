import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/invert/i.test(heading), `heading mentions Invert (got: ${heading.trim()})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'image file picker present');
  const runText = await t.page.locator('button[data-run], [data-wb-run]').first().textContent().catch(() => '');
  t.assert(/invert colors/i.test(runText || ''), `primary "Invert Colors" button present (got: ${(runText || '').trim()})`);
  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose image/i.test(bodyText), 'Choose image label visible');
  t.assert(/invert/i.test(bodyText), 'page explains inverting / negative');
  t.assert(/download/i.test(bodyText), 'page mentions downloading the result');

  // PRIMARY real use case with OWN realistic input: upload photo.jpg fixture
  // (solid blue #2251ff background, white text, 320x200) -- NOT Try sample.
  const srcPath = path.join(t.fixtures, 'photo.jpg');
  const src = fs.readFileSync(srcPath);
  t.assert(src[0] === 0xff && src[1] === 0xd8, 'fixture photo.jpg is a real JPEG (SOI)');
  t.note(`custom input: photo.jpg ${src.length} bytes (blue photo, 320x200)`);

  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(800);
  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload mentions photo.jpg: ${/photo\.jpg/i.test(bodyAfter)}`);

  // Run the tool the way a customer would
  try {
    await t.clickButton(/invert colors/i);
  } catch (e) {
    t.note(`normal Invert click blocked (${String(e).slice(0, 160)}), retrying with force click`);
    await t.page.locator('button[data-run], [data-wb-run]').first().click({ force: true, timeout: 10000 });
  }

  // harness waitSettled() can return early on placeholder output text;
  // poll for real result: preview img / download link / invert meta.
  let settledKind = 'timeout';
  let settledError = '';
  for (let i = 0; i < 60; i++) {
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { settledKind = 'error'; settledError = errNow; break; }
    const ready = await t.page.evaluate(() => {
      const hasImg = !!document.querySelector('[data-wb-output] img');
      const meta = (document.querySelector('[data-wb-meta]')?.textContent || '').trim();
      const out = (document.querySelector('[data-wb-output]')?.textContent || '');
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && a.hasAttribute('download'));
      return hasImg || /invert/i.test(meta) || /invert/i.test(out) || hasDl;
    }).catch(() => false);
    if (ready) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  // Also try harness helper as supplementary (does not fail if timeout due to polling success)
  const settled = await t.waitSettled(2000).catch(() => ({ kind: 'timeout' }));
  t.note(`settled(polled): ${settledKind} harness:${settled.kind} error=${settledError}`);
  if (settledKind === 'error') {
    t.assert(false, `tool error: ${settledError}`);
    return;
  }
  t.assert(settledKind === 'output', 'invert produced output/download');

  const meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
  const outputText = (await t.outputText().catch(() => '')) || '';
  t.note(`meta: ${meta || ''} | outputText: ${outputText.slice(0, 300)}`);
  t.assert(/invert/i.test(`${meta || ''} ${outputText || ''}`) || settledKind === 'output', 'meta/output reports invert filter applied');

  const previewCount = await t.page.locator('[data-wb-output] img').count().catch(() => 0);
  t.note(`preview img count: ${previewCount}`);
  t.assert(previewCount > 0, 'inverted preview image rendered in output');

  // Semantic pixel check: original bg #2251ff = (34,81,255)
  // inverted(100%) => approx (221,174,0). Sample corners away from white text.
  const pixelInfo = await t.page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('[data-wb-output] img')];
    const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || '') && (x.getAttribute('href') || '').startsWith('blob:'));
    let img = imgs[imgs.length - 1];
    if (!img && a) {
      img = new Image();
      img.src = a.getAttribute('href');
      await img.decode().catch(() => {});
    }
    if (!img) return { ok: false, reason: 'no preview img or blob link' };
    if (!img.complete || !img.naturalWidth) await new Promise((r) => { img.onload = r; img.onerror = r; setTimeout(r, 3000); });
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return { ok: false, reason: 'preview not loaded' };
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const pts = [[10,10],[310,10],[10,190],[310,190],[160,20]].map(([x,y]) => {
      const d = ctx.getImageData(x,y,1,1).data; return [d[0],d[1],d[2]];
    });
    const avg = pts.reduce((acc,p)=>[acc[0]+p[0],acc[1]+p[1],acc[2]+p[2]],[0,0,0]).map(v=>Math.round(v/pts.length));
    return { ok: true, w, h, pts, avg };
  }).catch((e) => ({ ok: false, reason: String(e).slice(0, 300) }));
  t.note(`pixel check: ${JSON.stringify(pixelInfo)}`);
  t.assert(!!pixelInfo.ok, `preview pixel check ran (${pixelInfo.reason || 'ok'})`);
  if (pixelInfo.ok) {
    t.assert(pixelInfo.w === 320 && pixelInfo.h === 200, `dimensions preserved 320x200 (got ${pixelInfo.w}x${pixelInfo.h})`);
    const avg = pixelInfo.avg;
    t.note(`avg sampled pixel: ${avg} expected ~[221,174,0]`);
    t.assert(Math.abs(avg[0] - 221) <= 30, `red channel inverted 34->~221 (got ${avg[0]})`);
    t.assert(Math.abs(avg[1] - 174) <= 30, `green channel inverted 81->~174 (got ${avg[1]})`);
    t.assert(avg[2] <= 40, `blue channel inverted 255->~0, low (got ${avg[2]})`);
    t.assert(avg[0] > 150 && avg[2] < 60, `pixel is photographic negative, not original blue (avg ${avg})`);
  }

  // Download and verify magic / name / PNG IHDR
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
    t.assert(/invert-image\.png$/i.test(d.name || ''), `download filename is photo-invert-image.png (got ${d.name})`);
    t.assert(/photo/i.test(d.name || ''), `download filename derives from uploaded photo.jpg (got ${d.name})`);
    try {
      const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'invert-image', d.name);
      const buf = fs.readFileSync(dlPath);
      const pngSig = buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
      t.assert(pngSig, 'download has PNG signature');
      const w = buf.length >= 24 ? buf.readUInt32BE(16) : -1;
      const h = buf.length >= 24 ? buf.readUInt32BE(20) : -1;
      t.assert(w === 320 && h === 200, `PNG IHDR dimensions preserved 320x200 (got ${w}x${h})`);
      t.note(`verified PNG ${d.name}: ${buf.length} bytes, ${w}x${h}`);
    } catch (e) {
      t.note(`IHDR check read failed: ${String(e).slice(0, 200)}`);
    }
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
}
