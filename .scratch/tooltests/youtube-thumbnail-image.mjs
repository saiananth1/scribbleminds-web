export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading=${heading}`);
  t.assert(/youtube thumbnail image/i.test(heading), `heading is Youtube Thumbnail Image (got: ${heading.trim()})`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/1280\s*[×x]\s*720/.test(bodyText), 'page/description mentions 1280x720 YouTube thumbnail size');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `image file input present (count=${fileCount})`);

  const modeSelect = t.page.locator('select[name="mode"]').first();
  t.assert((await modeSelect.count()) > 0, 'mode select present');
  let modeOptions = '';
  try { modeOptions = await modeSelect.locator('option').allInnerTexts(); } catch {}
  t.note(`mode options=${modeOptions.join(',')}`);
  t.assert(/cover/i.test(modeOptions.join(' ')) && /fit/i.test(modeOptions.join(' ')), 'mode offers cover and fit');

  const primaryBtn = t.page.getByRole('button', { name: 'Youtube Thumbnail Image' }).first();
  t.assert((await primaryBtn.count()) > 0, 'primary Youtube Thumbnail Image button present');
  t.assert(await primaryBtn.isVisible().catch(() => false), 'primary button visible');

  // CUSTOM real use case (not Try sample): upload my own photo.jpg fixture (320x200 JPEG)
  // and choose fit mode (non-default) so output must reflect MY choices.
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(600);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload mentions photo.jpg=${/photo\.jpg/i.test(afterUpload)}`);
  t.assert(/photo\.jpg/i.test(afterUpload), 'uploaded photo.jpg is shown/recognised on page');

  await t.fill('mode', 'fit');
  const modeVal = await modeSelect.inputValue().catch(() => '');
  t.note(`mode after fill=${modeVal}`);
  t.assert(modeVal === 'fit', `mode set to fit (got: ${modeVal})`);

  // Run the tool like a customer
  await t.clickButton('Youtube Thumbnail Image');

  // Poll until output reflects MY custom input (avoid placeholder false-positive via waitSettled)
  // NOTE: meta text renders in [data-wb-meta] sibling of [data-wb-output] (WorkbenchWorkflow.astro:222)
  let output = '';
  let meta = '';
  let downloadHref = '';
  let downloadName = '';
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    meta = (await t.page.locator('[data-wb-meta]').textContent().catch(() => '')) || '';
    const stage = await t.outputText().catch(() => '');
    output = `${meta} ${stage}`.trim();
    const dl = t.page.getByRole('link', { name: /Download/i }).first();
    if ((await dl.count()) > 0) {
      downloadName = (await dl.textContent().catch(() => '')) || '';
      downloadHref = (await dl.getAttribute('href').catch(() => '')) || '';
    }
    if (output.includes('1280') && output.includes('(fit)') && downloadName) break;
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`error while polling: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`meta=${meta} output=${output} downloadName=${downloadName} hasBlob=${downloadHref.startsWith('blob:')}`);

  const errText = await t.errorText().catch(() => '');
  t.assert(!errText, `no tool error (got: ${errText || 'none'})`);
  t.assert(/YouTube thumbnail/i.test(output), 'output meta labels YouTube thumbnail');
  t.assert(output.includes('320×200'), `output shows source 320×200 from photo.jpg (got: ${output})`);
  t.assert(output.includes('1280×720'), `output shows target 1280×720 (got: ${output})`);
  t.assert(output.includes('(fit)'), `output shows custom fit mode (got: ${output})`);
  t.assert(/photo-1280x720\.png/i.test(downloadName), `download link is photo-1280x720.png (got: ${downloadName.trim()})`);
  t.assert(downloadHref.startsWith('blob:'), 'download link is a blob URL');

  // Semantic check on preview image dimensions if present
  const previewDims = await t.page.evaluate(() => {
    const imgs = [...document.querySelectorAll('[data-wb-output] img')];
    return imgs.map((i) => ({ w: i.naturalWidth, h: i.naturalHeight, cw: i.clientWidth, ch: i.clientHeight }));
  }).catch(() => []);
  t.note(`preview imgs=${JSON.stringify(previewDims)}`);
  if (previewDims.length) {
    t.assert(previewDims.some((d) => d.w === 1280 && d.h === 720), `preview image is 1280x720 natural size (${JSON.stringify(previewDims)})`);
  }

  // Download and verify magic/size
  const clicked = await t.clickDownloadLink(/1280x720\.png/i);
  t.assert(clicked, 'clicked download link');
  await t.page.waitForTimeout(800);
  const saved = await t.saveDownloads();
  t.note(`saved downloads=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured');
  t.assert(saved.some((d) => d.bytes > 0), 'download non-empty');
  t.assert(saved.some((d) => d.magic === 'png'), `download magic is png (got: ${saved.map((d) => d.magic).join(',')})`);
  t.assert(saved.some((d) => /photo-1280x720\.png/i.test(d.name)), `download filename photo-1280x720.png (got: ${saved.map((d) => d.name).join(',')})`);
}
