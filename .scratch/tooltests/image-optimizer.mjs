export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/image optimizer/i.test(h || ''), `heading is Image Optimizer: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count().catch(() => 0);
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  const qualityCount = await t.page.locator('input[name="quality"]').count().catch(() => 0);
  t.assert(qualityCount > 0, `quality input present (count=${qualityCount})`);

  const buttons = await t.page.getByRole('button').allTextContents().catch(() => []);
  t.note(`buttons: ${buttons.map((b) => b.trim()).join(' | ')}`);
  t.assert(buttons.some((b) => /image optimizer/i.test(b)), 'primary Image Optimizer button present');

  // PRIMARY real use case with OWN input: upload photo.jpg (not Try sample) and set custom quality 85 (default 72)
  await t.uploadFirst('photo.jpg');
  await t.page.waitForTimeout(500);

  const fileStatus = await t.page.evaluate(() => {
    const el = document.querySelector('[data-wb-file-label]');
    return el ? (el.textContent || '').trim() : '';
  }).catch(() => '');
  t.note(`file status after upload: ${fileStatus}`);
  t.assert(/photo\.jpg/i.test(fileStatus) || fileStatus.length > 0, `upload reflected in file status: ${fileStatus}`);

  try {
    await t.fill('quality', '85');
  } catch (e) {
    t.note(`fill(quality) failed, falling back to number input: ${String(e).slice(0, 200)}`);
    await t.page.locator('input[type="number"]').first().fill('85');
  }
  const qval = await t.page.evaluate(() => {
    const el = document.querySelector('input[name="quality"], input[type="number"]');
    return el ? String(el.value) : '';
  }).catch(() => '');
  t.note(`quality value after fill: ${qval}`);
  t.assert(qval === '85', `quality set to custom 85 (got ${qval})`);

  // Run the tool like a customer
  await t.clickButton(/image optimizer/i);

  // Poll until output/meta reflects OUR custom 85% input (avoid waitSettled false-positive on placeholder)
  let meta = '';
  let out = '';
  let err = '';
  for (let i = 0; i < 60; i++) {
    await t.page.waitForTimeout(500);
    meta = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-meta]');
      return el ? (el.textContent || '').trim() : '';
    }).catch(() => '');
    out = await t.outputText().catch(() => '');
    err = await t.errorText().catch(() => '');
    if (/85%/.test(meta) && /Optimized/i.test(meta)) break;
    if (err) break;
  }
  t.note(`meta: ${meta}`);
  t.note(`outputText(seed): ${(out || '').slice(0, 300)}`);
  t.note(`error: ${err}`);

  t.assert(!err, `no tool error (got: ${err || 'none'})`);
  t.assert(/Optimized 1 image\(s\) to WebP at 85% quality/i.test(meta), `output meta reflects custom 85% WebP optimization: ${meta}`);

  // Verify download link exists then capture download
  const dlLinkCount = await t.page.getByRole('link', { name: /Download.*\.webp/i }).count().catch(() => 0);
  t.note(`download .webp link count: ${dlLinkCount}`);
  t.assert(dlLinkCount > 0, 'Download *.webp link present in output');

  const clicked = await t.clickDownloadLink(/Download.*\.webp/i);
  t.note(`clickDownloadLink clicked=${clicked}`);
  await t.page.waitForTimeout(1000);

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, `download captured (${dl.length})`);
  if (dl.length > 0) {
    const d = dl[0];
    t.assert(d.bytes > 0, `download non-empty bytes=${d.bytes} name=${d.name} magic=${d.magic}`);
    t.assert(/\.webp$/i.test(d.name || ''), `download filename ends .webp: ${d.name}`);
    t.assert(d.magic === 'webp', `download magic is webp/RIFF-WEBP (got ${d.magic}, bytes=${d.bytes})`);
  }
}
