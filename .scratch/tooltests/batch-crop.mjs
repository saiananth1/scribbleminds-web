import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /Batch Crop/i.test(h), `heading is Batch Crop: ${h}`);

  const controls = await t.page.evaluate(() => {
    const fileInputs = [...document.querySelectorAll('input[type="file"]')].map((e) => ({
      name: e.getAttribute('name'), id: e.id, multiple: e.multiple, accept: e.getAttribute('accept') || '',
    }));
    const selects = [...document.querySelectorAll('select')].map((e) => ({
      name: e.getAttribute('name'), id: e.id,
      options: [...e.options].map((o) => o.value),
      value: e.value,
    }));
    const buttons = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    return { fileInputs, selects, buttons };
  });
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.fileInputs.length > 0, 'file input present');
  t.assert(controls.fileInputs.some((f) => f.multiple), 'file input allows multiple files (batch)');
  t.assert(controls.buttons.some((b) => /Batch Crop/i.test(b)), `primary Batch Crop button present: ${controls.buttons.join(' | ')}`);
  t.assert(controls.selects.some((s) => s.options.includes('16:9')), `ratio select offers 16:9: ${JSON.stringify(controls.selects)}`);

  // PRIMARY CUSTOM ACTION: upload my own two images (not Try sample alone)
  await t.uploadFirst(['sample.png', 'photo.jpg']);
  await t.page.waitForTimeout(1000);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after-upload contains 2-files=${/2 files/i.test(afterUpload)} sample.png=${afterUpload.includes('sample.png')} photo.jpg=${afterUpload.includes('photo.jpg')}`);
  t.assert(/2 files/i.test(afterUpload), 'uploaded 2 files shown in UI');

  // Choose a NON-DEFAULT ratio (default is 1:1) the way a customer would for a video thumbnail / banner
  let ratioSet = false;
  try {
    await t.fill('ratio', '16:9');
    ratioSet = true;
    t.note('set ratio via t.fill(ratio, 16:9)');
  } catch (e) {
    t.note(`t.fill ratio failed: ${String(e).slice(0, 200)}`);
  }
  if (!ratioSet) {
    await t.page.locator('select').first().selectOption('16:9');
    ratioSet = true;
    t.note('set ratio via first select selectOption(16:9)');
  }
  const settingsNow = await t.page.evaluate(() => ({
    selects: [...document.querySelectorAll('select')].map((e) => `${e.name}:${e.value}`),
  }));
  t.note(`settings now: ${JSON.stringify(settingsNow)}`);
  t.assert(settingsNow.selects.some((s) => s.includes('16:9')), `ratio set to custom 16:9 (got ${settingsNow.selects.join(',')})`);

  // Run the primary action
  await t.clickButton(/Batch Crop/i);
  t.note('clicked Batch Crop');

  // Poll until output reflects OUR custom input (2 images to 16:9), avoiding placeholder false-positives.
  let out = '';
  let err = '';
  let bodyAfter = '';
  const started = Date.now();
  while (Date.now() - started < 45000) {
    out = await t.outputText().catch(() => '');
    err = await t.errorText().catch(() => '');
    bodyAfter = await t.page.locator('body').innerText().catch(() => '');
    if (err) break;
    if (/Center-cropped 2 image\(s\) to 16:9/i.test(out) || /Center-cropped 2 image\(s\) to 16:9/i.test(bodyAfter)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`outputHook: ${out.slice(0, 500)}`);
  t.note(`error: ${err}`);
  const combined = `${out}\n${bodyAfter}`;
  const match = combined.match(/Center-cropped[^\n]*/);
  t.note(`meta match: ${match ? match[0] : '(none)'}`);
  t.assert(!err, `no tool error (err=${err})`);
  t.assert(/Center-cropped 2 image\(s\) to 16:9/i.test(combined), `output confirms 2 images center-cropped to 16:9: ${match ? match[0] : '(missing)'}`);
  t.assert(/Delivered as ZIP/i.test(combined), 'output says delivered as ZIP for batch (multiple files)');

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  t.assert(clicked, 'download link present and clickable');

  // Give Playwright a moment to register the download event if needed
  for (let i = 0; i < 20 && (!t.downloads || t.downloads.length === 0); i++) {
    await t.page.waitForTimeout(500);
  }

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, `at least one download captured: ${JSON.stringify(dl)}`);
  t.assert(dl.some((d) => d.bytes > 500), `download non-empty bytes>500: ${JSON.stringify(dl)}`);
  t.assert(dl.some((d) => d.magic === 'zip'), `batch download is ZIP: ${JSON.stringify(dl.map((d) => d.magic))}`);
  t.assert(dl.some((d) => /cropped-images\.zip/i.test(d.name)), `download named cropped-images.zip: ${JSON.stringify(dl.map((d) => d.name))}`);

  // Semantic check inside the ZIP: entries named *-crop-16x9.png with PNG signatures
  const zipName = dl.find((d) => /cropped-images\.zip/i.test(d.name))?.name || dl[0]?.name || 'cropped-images.zip';
  const zipPath = path.join(process.cwd(), '.scratch', 'downloads', 'batch-crop', zipName);
  try {
    const buf = fs.readFileSync(zipPath);
    const latin = buf.toString('latin1');
    const hasSample = latin.includes('sample-crop-16x9.png');
    const hasPhoto = latin.includes('photo-crop-16x9.png');
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const pngCount = buf.toString('latin1').split(pngSig.toString('latin1')).length - 1;
    const info = `zipBytes=${buf.length} hasSample16x9=${hasSample} hasPhoto16x9=${hasPhoto} pngSigCount=${pngCount}`;
    t.note(info);
    t.assert(buf.length > 0 && buf[0] === 0x50 && buf[1] === 0x4b, `cropped-images.zip has PK zip magic (${info})`);
    t.assert(hasSample && hasPhoto, `ZIP contains both 16:9-cropped entries sample-crop-16x9.png + photo-crop-16x9.png (${info})`);
    t.assert(pngCount >= 2, `ZIP entries are PNG images (found ${pngCount} PNG signatures, expected >=2) (${info})`);
  } catch (e) {
    t.note(`zip read failed (${zipPath}): ${e.message}`);
    t.assert(false, `could read cropped-images.zip at ${zipPath}: ${e.message}`);
  }
}
