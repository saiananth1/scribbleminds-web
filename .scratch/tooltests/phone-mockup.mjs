export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading=${h}`);
  t.assert(/Phone Screen Mockup Frame/i.test(h || ''), `heading is Phone Screen Mockup Frame: ${h}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Mobile screenshot/i.test(bodyText), 'Mobile screenshot upload label present');
  t.assert(/Backdrop color/i.test(bodyText), 'Backdrop color control present');
  const runBtnCount = await t.page.getByRole('button', { name: /Render Phone Frame/i }).count();
  t.assert(runBtnCount > 0, 'Render Phone Frame button present');
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'file input present');

  // Custom real use case: upload own fixture screenshot (not Try sample alone)
  // Use photo.jpg (320x200 realistic photo) to frame for a product/app listing.
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(800);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload snippet=${afterUpload.slice(0, 400)}`);
  t.assert(/photo\.jpg/i.test(afterUpload), 'uploaded photo.jpg filename shown after upload');

  // Custom backdrop colour (peach) — proves non-default/custom action
  try {
    await t.fill('background', '#ffe8cc');
  } catch (e) {
    t.note(`fill background failed, trying raw: ${e.message}`);
    await t.page.locator('input[name="background"]').fill('#ffe8cc');
  }
  const bgVal = await t.page.locator('input[name="background"]').inputValue().catch(() => '');
  t.note(`background value=${bgVal}`);
  t.assert(bgVal === '#ffe8cc', `custom backdrop #ffe8cc applied (got ${bgVal})`);

  // Run primary action
  await t.clickButton(/Render Phone Frame/i);
  // waitSettled returns immediately on placeholder output text, so poll for real result
  let outText = '';
  let settledKind = 'timeout';
  for (let i = 0; i < 40; i++) {
    await t.page.waitForTimeout(750);
    const err = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-error]');
      return el && !el.hidden ? (el.textContent || '').trim() : '';
    }).catch(() => '');
    if (err) { settledKind = 'error'; outText = err; break; }
    outText = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    }).catch(() => '');
    const hasDl = await t.page.evaluate(() => [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')))).catch(() => false);
    if (/Framed screenshot inside phone mockup/i.test(outText) || hasDl) { settledKind = 'output'; break; }
  }
  const settled = { kind: settledKind, output: outText };
  t.note(`settled kind=${settled.kind} output=${(settled.output || '').slice(0, 300)}`);
  if (settled.kind === 'error') {
    t.assert(false, `tool error: ${settled.error}`);
    return;
  }
  t.assert(settled.kind === 'output', 'tool produced output after Render Phone Frame');
  const extraText = await t.page.evaluate(() => {
    const sels = ['[data-wb-meta]', '[data-wb-status]', '[data-wb-actions]'];
    return sels.map((s) => { const el = document.querySelector(s); return el ? (el.textContent || '').trim() : ''; }).join(' | ');
  }).catch(() => '');
  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  t.note(`outputText=${outText.slice(0, 500)} extra=${extraText.slice(0, 500)} bodyAfter=${bodyAfter.slice(bodyAfter.indexOf('Output'), bodyAfter.indexOf('Output') + 600)}`);
  t.assert(/Framed screenshot inside phone mockup/i.test(outText + extraText + bodyAfter), 'output meta says framed inside phone mockup');

  // Preview image, if any, should be larger than source 320x200 due to bezel/padding (expected 320+72=392 x 200+72+96=368)
  const preview = await t.page.evaluate(() => {
    const imgs = [...document.querySelectorAll('[data-wb-output] img, [data-wb-output] canvas')];
    return imgs.map((el) => ({ tag: el.tagName, w: el.naturalWidth || el.width, h: el.naturalHeight || el.height, src: (el.src || '').slice(0, 30) }));
  }).catch(() => []);
  t.note(`preview=${JSON.stringify(preview)}`);
  if (preview.length) {
    const p = preview[0];
    t.assert(p.w >= 380 && p.h >= 350, `preview framed larger than source: ${p.w}x${p.h}`);
  } else {
    t.note('no preview img/canvas in output (will rely on download)');
  }

  // Download and verify magic/size/name
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink=${clicked}`);
  let saved = await t.saveDownloads();
  if (!saved.length) {
    // fallback: click any download link by text again
    await t.page.waitForTimeout(800);
    saved = await t.saveDownloads();
  }
  t.note(`downloads=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured');
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 0, `download non-empty bytes=${d.bytes}`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
    t.assert(/phone-mockup.*\.png/i.test(d.name), `download filename contains phone-mockup.png: ${d.name}`);
    t.assert(d.bytes > 1000, `download substantial size >1000 bytes: ${d.bytes}`);
  }
}
