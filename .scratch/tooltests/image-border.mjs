export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/border/i.test(heading), `heading mentions border: ${heading}`);

  // Controls present (customer-visible)
  const hasFile = await t.page.locator('input[type="file"]').count();
  const hasWidth = await t.page.locator('input[name="borderWidth"]').count();
  const hasColor = await t.page.locator('input[name="color"]').count();
  const hasRun = await t.page.getByRole('button', { name: 'Add Border' }).count();
  t.assert(hasFile > 0, 'file upload input present');
  t.assert(hasWidth > 0, 'borderWidth input present');
  t.assert(hasColor > 0, 'frame color input present');
  t.assert(hasRun > 0, '"Add Border" primary button present');
  const labels = await t.page.locator('form').first().textContent();
  t.assert(/Border width \(px\)/.test(labels || ''), 'Border width label visible');
  t.assert(/Frame color/.test(labels || ''), 'Frame color label visible');

  // PRIMARY real use case with OWN realistic input (not just Try sample):
  // upload our sample photo (480x300 PNG fixture) and add a custom 36px charcoal matte frame.
  await t.uploadFirst(['sample.png']);
  await t.page.waitForTimeout(500);
  const fileStatus = await t.page.locator('[data-wb-file-label]').first().textContent().catch(() => '');
  t.note(`file status after upload: ${fileStatus}`);
  t.assert(/sample\.png/i.test(fileStatus || ''), `uploaded file shown in status: ${fileStatus}`);

  await t.fill('borderWidth', '36');
  await t.fill('color', '#1f2937');
  const widthVal = await t.page.locator('input[name="borderWidth"]').inputValue();
  const colorVal = await t.page.locator('input[name="color"]').inputValue();
  t.assert(widthVal === '36', `borderWidth set to 36 (got ${widthVal})`);
  t.assert(colorVal.toLowerCase() === '#1f2937', `color set to #1f2937 (got ${colorVal})`);

  // Run the way a customer would
  await t.clickButton('Add Border');
  // NOTE: harness waitSettled() sees the placeholder text as "output", so poll
  // specifically for the result meta / download link / error instead.
  let settledKind = 'timeout';
  try {
    await t.page.waitForFunction(() => {
      const meta = document.querySelector('[data-wb-meta]');
      if (meta && !meta.hidden && (meta.textContent || '').trim().length > 0) return true;
      const err = document.querySelector('[data-wb-error]');
      if (err && !err.hidden && (err.textContent || '').trim().length > 0) return true;
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
    }, { timeout: 30000 });
    const errText = (await t.page.locator('[data-wb-error]').textContent().catch(() => '')) || '';
    const metaTextNow = (await t.page.locator('[data-wb-meta]').textContent().catch(() => '')) || '';
    settledKind = metaTextNow.trim() ? 'output' : (errText.trim() ? 'error' : 'output');
    t.note(`polled settled kind=${settledKind} meta=${metaTextNow} err=${errText}`);
    if (settledKind === 'error') {
      t.assert(false, `tool error: ${errText}`);
      return;
    }
  } catch (e) {
    t.note(`poll timeout: ${String(e).slice(0, 200)}`);
  }
  t.assert(settledKind === 'output', 'run produced output/download');

  // Semantic verification: meta text should report 36px border and 552 x 372 (480+72 x 300+72)
  const meta = (await t.page.locator('[data-wb-meta]').textContent().catch(() => '')) || '';
  const output = (await t.page.evaluate(() => {
    const el = document.querySelector('[data-wb-output]');
    return el ? (el.textContent || '').trim() : '';
  }).catch(() => '')) || '';
  t.note(`meta: ${meta} | outputText: ${output.slice(0, 200)}`);
  t.assert(/Added 36px border/.test(meta), `meta reports Added 36px border: ${meta}`);
  t.assert(/552\s*×\s*372/.test(meta), `meta reports framed size 552 × 372: ${meta}`);

  // Pixel-level verification on the preview image blob rendered in output:
  // corner (inside the 36px frame) must be exactly the chosen charcoal #1f2937 = (31,41,55),
  // and the centre must NOT be that frame colour (it's the original photo gradient).
  const pixelCheck = await t.page.evaluate(async () => {
    const img = document.querySelector('[data-wb-output] img');
    if (!img) return { error: 'no preview img in output' };
    const w = img.naturalWidth, h = img.naturalHeight;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const corner = ctx.getImageData(5, 5, 1, 1).data;
    const edgeMid = ctx.getImageData(Math.floor(w / 2), 5, 1, 1).data;
    const centre = ctx.getImageData(Math.floor(w / 2), Math.floor(h / 2), 1, 1).data;
    return {
      w, h,
      corner: [corner[0], corner[1], corner[2], corner[3]],
      edgeMid: [edgeMid[0], edgeMid[1], edgeMid[2], edgeMid[3]],
      centre: [centre[0], centre[1], centre[2], centre[3]],
    };
  }).catch((e) => ({ error: String(e) }));
  t.note(`pixelCheck: ${JSON.stringify(pixelCheck)}`);
  t.assert(pixelCheck && pixelCheck.w === 552 && pixelCheck.h === 372,
    `preview natural size is 552x372 (got ${pixelCheck && pixelCheck.w}x${pixelCheck && pixelCheck.h})`);
  const isCharcoal = (p) => Array.isArray(p) && Math.abs(p[0] - 31) <= 2 && Math.abs(p[1] - 41) <= 2 && Math.abs(p[2] - 55) <= 2;
  t.assert(isCharcoal(pixelCheck.corner), `corner pixel is frame colour #1f2937 (got ${JSON.stringify(pixelCheck.corner)})`);
  t.assert(isCharcoal(pixelCheck.edgeMid), `top-edge midpoint pixel is frame colour (got ${JSON.stringify(pixelCheck.edgeMid)})`);
  t.assert(pixelCheck.centre && !isCharcoal(pixelCheck.centre), `centre pixel is original photo, not frame (got ${JSON.stringify(pixelCheck.centre)})`);

  // Download verification: captured PNG must be non-empty with PNG magic
  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link present and clicked');
  await t.page.waitForTimeout(500);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured');
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 1000, `download non-trivial size: ${d.name} ${d.bytes} bytes`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
    t.assert(/bordered\.png$/i.test(d.name), `download filename ends -bordered.png (got ${d.name})`);
  }
}
