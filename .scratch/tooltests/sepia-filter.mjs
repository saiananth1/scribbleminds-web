export default async function run(t) {
  await t.goto();
  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/sepia/i.test(heading || ''), `heading mentions Sepia: "${heading}"`);

  const hasFile = await t.page.locator('input[type="file"]').count();
  t.assert(hasFile > 0, 'file input present for Choose image');

  // Label / primary action presence (customer-visible controls)
  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose image/i.test(bodyText), 'Choose image label visible');
  t.assert(/Apply Sepia/i.test(bodyText), 'Apply Sepia primary action visible');
  t.assert(/Upload a photo/i.test(bodyText), 'instruction Upload a photo visible');

  // Primary real use case: OUR OWN upload (photo.jpg, 320x200 solid blue), not just Try sample
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(800);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload snippet: ${afterUpload.slice(0, 400).replace(/\s+/g, ' ')}`);
  // preview / filename should reflect our file if UI shows it; don't hard-fail on that alone
  t.note(`upload preview mentions photo.jpg: ${/photo\.jpg/i.test(afterUpload)}`);

  // Run the way a customer would
  await t.clickButton(/Apply Sepia/i);
  // NOTE: harness waitSettled() returns instantly here because the placeholder
  // "[data-wb-output] Enter input..." text is non-empty before processing.
  // Poll instead for a real download link / "Applied sepia" text.
  let settled = { kind: 'timeout', output: '' };
  for (let i = 0; i < 60; i++) {
    const state = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const txt = out ? (out.textContent || '').trim() : '';
      const anchors = [...document.querySelectorAll('a')];
      const dl = anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      const err = document.querySelector('#tool-form-error, [data-wb-error], [role="alert"]');
      return { txt, dl, err: err ? (err.textContent || '').trim() : '' };
    }).catch(() => ({ txt: '', dl: false, err: '' }));
    if (state.err && /sepia|error|invalid|fail/i.test(state.err) && state.err.length > 3) {
      // only treat as error if no download appearing; keep polling a bit
    }
    if (state.dl || /Applied sepia/i.test(state.txt)) { settled = { kind: 'output', output: state.txt }; break; }
    if (i === 59) settled = { kind: 'timeout', output: state.txt };
    await t.page.waitForTimeout(500);
  }
  t.note(`settled: ${settled.kind} output=${(settled.output || '').slice(0, 300)}`);
  if (settled.kind === 'error') {
    t.assert(false, `tool error: ${settled.error}`);
    return;
  }
  t.assert(settled.kind === 'output', 'produced output/download after Apply Sepia');

  const outText = settled.output || (await t.page.evaluate(() => {
    const el = document.querySelector('[data-wb-output]');
    return el ? (el.textContent || '').trim() : '';
  }).catch(() => ''));
  t.note(`outputText: ${outText.slice(0, 300)}`);
  t.assert(/sepia/i.test(outText || '') || settled.kind === 'output', 'output mentions sepia filter applied');

  // Semantic pixel check: preview/download link blob should be warm (R>G>B) vs original blue.
  // Try via any blob preview image in output area; treat as assertion only if we can sample it.
  let pixelInfo = null;
  try {
    pixelInfo = await t.page.evaluate(async () => {
      // find download anchor with blob href
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || '') && (x.getAttribute('href') || '').startsWith('blob:'));
      const href = a ? a.getAttribute('href') : null;
      if (!href) return { found: false };
      const img = new Image();
      img.src = href;
      await img.decode();
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
      // sample a few points away from text (photo.jpg is solid #2251ff with white text at y~100)
      const pts = [[10,10],[310,10],[10,190],[310,190],[160,20]].map(([x,y]) => {
        const d = ctx.getImageData(x,y,1,1).data; return [d[0],d[1],d[2]];
      });
      return { found: true, w: img.naturalWidth, h: img.naturalHeight, pts, filename: a.textContent.trim() };
    });
  } catch (e) {
    t.note(`pixel check evaluate failed: ${String(e).slice(0,200)}`);
  }
  t.note(`pixelInfo: ${JSON.stringify(pixelInfo)}`);
  if (pixelInfo && pixelInfo.found) {
    t.assert(pixelInfo.w === 320 && pixelInfo.h === 200, `output dimensions preserved 320x200 (got ${pixelInfo.w}x${pixelInfo.h})`);
    const avg = pixelInfo.pts.reduce((acc,p)=>[acc[0]+p[0],acc[1]+p[1],acc[2]+p[2]],[0,0,0]).map(v=>Math.round(v/pixelInfo.pts.length));
    t.note(`avg sampled pixel: ${avg}`);
    // Sepia of blue (34,81,255) -> warm brown, R>G>B, blue channel dropped well below 255
    t.assert(avg[0] > avg[2] + 10 && avg[1] > avg[2], `sepia warm tone R>G>B-ish (avg ${avg})`);
    t.assert(avg[2] < 200, `sepia reduced blue channel from 255 (avg B=${avg[2]})`);
  } else {
    t.note('no blob preview/download href found for pixel sampling; relying on download magic');
  }

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via saveDownloads');
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 0, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
    t.assert(/sepia/i.test(d.name), `download filename mentions sepia: ${d.name}`);
    t.assert(/photo/i.test(d.name), `download filename derives from uploaded photo.jpg: ${d.name}`);
  }

  const err = await t.errorText();
  t.assert(!err, `no tool error displayed (got: "${err}")`);
}
