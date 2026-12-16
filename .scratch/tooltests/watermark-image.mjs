export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /watermark/i.test(h), `heading mentions watermark: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input(s) present: ${fileCount}`);

  const textLabelCount = await t.page.getByLabel('Watermark text').count();
  t.assert(textLabelCount > 0, 'Watermark text field present');
  const opacityCount = await t.page.getByLabel('Watermark opacity (%)').count();
  t.assert(opacityCount > 0, 'Watermark opacity field present');
  const placementCount = await t.page.getByLabel('Text placement').count();
  t.assert(placementCount > 0, 'Text placement select present');
  const btnTexts = await t.page.getByRole('button').allTextContents().catch(() => []);
  t.note(`buttons before upload: ${JSON.stringify(btnTexts)} (primary action appears/enables after file+text, checked below)`);

  // PRIMARY CUSTOM USE CASE: own realistic input (photo.jpg, not Try sample)
  const CUSTOM = 'QA-CUSTOM-42';
  await t.upload('[data-group="image"] input[type="file"]', ['photo.jpg']);
  await t.page.waitForTimeout(1000);

  const origImgCount = await t.page.getByRole('img', { name: 'Preview of the original image' }).count();
  t.note(`original preview count after upload: ${origImgCount}`);
  t.assert(origImgCount > 0, 'original preview visible after uploading photo.jpg');

  await t.page.getByLabel('Watermark text').fill(CUSTOM);
  await t.page.getByLabel('Text placement').selectOption('center');
  await t.page.getByLabel('Watermark opacity (%)').fill('100');

  const txtVal = await t.page.getByLabel('Watermark text').inputValue().catch(() => '');
  const placeVal = await t.page.getByLabel('Text placement').inputValue().catch(() => '');
  const opVal = await t.page.getByLabel('Watermark opacity (%)').inputValue().catch(() => '');
  t.note(`custom values text=${txtVal} placement=${placeVal} opacity=${opVal}`);
  t.assert(txtVal === CUSTOM, `custom watermark text entered: ${txtVal}`);
  t.assert(placeVal === 'center', `custom placement center: ${placeVal}`);
  t.assert(opVal === '100', `custom opacity 100: ${opVal}`);

  const btnTexts2 = await t.page.getByRole('button').allTextContents().catch(() => []);
  const btnCount2 = await t.page.getByRole('button', { name: /Watermark image/i }).count();
  t.note(`buttons after upload/fill: ${JSON.stringify(btnTexts2)}`);
  t.assert(btnCount2 > 0, `primary Watermark image button present after upload/fill (count=${btnCount2})`);

  await t.clickButton('Watermark image');
  t.note('clicked Watermark image');

  // Poll until finished preview / download link reflects OUR run (not default placeholder)
  let ready = false;
  let lastErr = '';
  for (let i = 0; i < 60; i++) {
    const finCount = await t.page.getByRole('img', { name: 'Preview of the finished image' }).count();
    const dlCount = await t.page.getByRole('link', { name: /Download/i }).count();
    let finVisible = false;
    if (finCount > 0) finVisible = await t.page.getByRole('img', { name: 'Preview of the finished image' }).first().isVisible().catch(() => false);
    let dlVisible = false;
    if (dlCount > 0) dlVisible = await t.page.getByRole('link', { name: /Download/i }).first().isVisible().catch(() => false);
    const err = await t.errorText();
    if (err) lastErr = err;
    if (finVisible || dlVisible) { ready = true; t.note(`ready at iter ${i} finVisible=${finVisible} dlVisible=${dlVisible}`); break; }
    if (err) { t.note(`error seen: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(ready, `finished preview/download appeared after custom run (err=${lastErr})`);
  if (!ready) {
    const settled = await t.waitSettled(5000);
    t.note(`settled fallback: ${JSON.stringify(settled)}`);
    t.assert(false, `no output produced; error=${lastErr}`);
    return;
  }

  await t.page.waitForTimeout(600);

  // Semantic pixel check in-page: center should differ from original (watermark text),
  // corner should be (near-)identical, dimensions should match photo.jpg (320x200).
  const diff = await t.page.evaluate(async () => {
    const imgs = [...document.images];
    const orig = imgs.find((i) => /original/i.test(i.alt || ''));
    const fin = imgs.find((i) => /finished/i.test(i.alt || ''));
    if (!orig || !fin) return { error: 'missing imgs', alts: imgs.map((i) => i.alt) };
    const waitImg = (im) => im.complete && im.naturalWidth > 0 ? Promise.resolve() : new Promise((r) => { im.onload = r; im.onerror = r; setTimeout(r, 3000); });
    await waitImg(orig); await waitImg(fin);
    function dataFor(img) {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return { w: c.width, h: c.height, data: ctx.getImageData(0, 0, c.width, c.height).data };
    }
    let od, fd;
    try { od = dataFor(orig); fd = dataFor(fin); } catch (e) { return { error: String(e) }; }
    function countDiff(x0, x1, y0, y1) {
      let diffCount = 0, total = 0, maxDelta = 0;
      const w = od.w;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const idx = (y * w + x) * 4;
        const d = Math.abs(od.data[idx] - fd.data[idx]) + Math.abs(od.data[idx+1] - fd.data[idx+1]) + Math.abs(od.data[idx+2] - fd.data[idx+2]);
        if (d > maxDelta) maxDelta = d;
        if (d > 30) diffCount++;
        total++;
      }
      return { diffCount, total, maxDelta };
    }
    const W = od.w, H = od.h;
    const center = countDiff(Math.floor(W*0.25), Math.floor(W*0.75), Math.floor(H*0.35), Math.floor(H*0.65));
    const corner = countDiff(0, Math.min(30, W), 0, Math.min(30, H));
    return { origW: od.w, origH: od.h, finW: fd.w, finH: fd.h, center, corner, origAlt: orig.alt, finAlt: fin.alt };
  }).catch((e) => ({ error: String(e) }));

  t.note(`pixel diff: ${JSON.stringify(diff)}`);
  t.assert(!diff.error, `pixel comparison ran: ${diff.error || 'ok'}`);
  t.assert(diff.finW === 320 && diff.finH === 200, `finished dimensions match photo.jpg 320x200 (got ${diff.finW}x${diff.finH})`);
  t.assert(diff.center && diff.center.diffCount > 20, `center region changed by watermark text (diffCount=${diff.center?.diffCount}/${diff.center?.total})`);
  t.assert(diff.corner && diff.corner.diffCount === 0, `corner unchanged for center placement (diffCount=${diff.corner?.diffCount})`);

  // Download the result like a customer and verify file
  const clickedDl = await t.clickDownloadLink(/Download/i);
  t.assert(clickedDl, 'download link clicked');
  await t.page.waitForTimeout(1200);
  const saves = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saves)}`);
  t.assert(saves.length > 0, `at least one download captured: ${saves.length}`);
  t.assert(saves.length > 0 && saves.every((s) => s.bytes > 1000), `download(s) non-empty >1KB: ${JSON.stringify(saves)}`);
  t.assert(saves.some((s) => s.magic === 'png'), `download magic is png: ${saves.map((s) => s.magic).join(',')}`);
  t.assert(saves.some((s) => /watermark/i.test(s.name || '')), `download name mentions watermark: ${saves.map((s) => s.name).join(',')}`);
}
