import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /Batch Convert/i.test(h), `heading is Batch Convert: ${h}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body-start: ${body0.slice(0, 1500)}`);
  t.assert(/Batch Convert/i.test(body0), 'page shows Batch Convert controls/action');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  // PRIMARY CUSTOM ACTION: upload my own two fixture images (not Try sample)
  await t.uploadFirst(['photo.jpg', 'sample.png']);
  await t.page.waitForTimeout(1000);

  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after-upload: ${afterUpload.slice(0, 1500)}`);
  // Workbench shows an aggregate count, not individual filenames, in innerText
  t.assert(/2 files/i.test(afterUpload), 'uploaded 2 files shown in UI');
  const fileInputVal = await t.page.locator('input[type="file"]').first().inputValue().catch(() => '');
  t.note(`file input value: ${fileInputVal}`);
  t.assert(/photo\.jpg/i.test(fileInputVal), `first uploaded file is photo.jpg (value=${fileInputVal})`);

  // Choose a non-default target format + quality the way a customer would
  let formatOk = false;
  try {
    await t.fill('format', 'jpg');
    formatOk = true;
  } catch (e) {
    t.note(`fill format failed: ${e.message}`);
    // fallback: first select on page
    try { await t.page.locator('select').first().selectOption('jpg'); formatOk = true; } catch (e2) { t.note(`fallback select failed: ${e2.message}`); }
  }
  try { await t.fill('quality', '72'); } catch (e) { t.note(`fill quality failed: ${e.message}`); }

  const ctrlVals = await t.page.evaluate(() =>
    [...document.querySelectorAll('select, input')].map((el) => `${el.name || el.id}:${el.tagName}:${el.value}`).join(' | ')
  ).catch(() => '');
  t.note(`controls after set: ${ctrlVals}`);
  t.assert(formatOk && /jpg/i.test(ctrlVals), `format control set to jpg (controls=${ctrlVals})`);

  // Run the primary action
  await t.clickButton(/Batch Convert/i);
  t.note('clicked Batch Convert');

  // Poll until output reflects OUR custom input (2 files -> JPG), avoiding placeholder false-positives.
  // Note: result meta text is rendered in page body/preview, not necessarily [data-wb-output], so poll body too.
  let out = '';
  let err = '';
  let bodyAfter = '';
  for (let i = 0; i < 60; i++) {
    out = await t.outputText().catch(() => '');
    err = await t.errorText().catch(() => '');
    bodyAfter = await t.page.locator('body').innerText().catch(() => '');
    if (err) break;
    if (/Converted 2 image/i.test(out) || /Converted 2 image/i.test(bodyAfter)) break;
    if (t.downloads && t.downloads.length) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`outputHook: ${out}`);
  t.note(`bodyAfterSnippet: ${bodyAfter.slice(bodyAfter.indexOf('Output'), bodyAfter.indexOf('Output') + 800)}`);
  t.note(`error: ${err}`);
  const combined = `${out}\n${bodyAfter}`;
  t.assert(!err, `no tool error (err=${err})`);
  t.assert(/Converted 2 image\(s\) to JPG/i.test(combined), `output confirms 2 images converted to JPG: ${combined.match(/Converted 2[^\\n]*/)?.[0] || '(not in body, checking download below)'}`);

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  t.assert(clicked, 'download link present and clickable');

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, `at least one download captured: ${JSON.stringify(dl)}`);
  t.assert(dl.some((d) => d.bytes > 500), `download non-empty bytes>500: ${JSON.stringify(dl)}`);
  t.assert(dl.some((d) => d.magic === 'zip'), `batch download is ZIP: ${JSON.stringify(dl.map((d) => d.magic))}`);

  // Semantic check inside the ZIP: central directory filenames are plaintext
  const zipPath = path.join(process.cwd(), '.scratch', 'downloads', 'batch-convert', 'converted-images.zip');
  let zipInfo = '';
  try {
    const buf = fs.readFileSync(zipPath);
    const hasPhoto = buf.includes('photo.jpg');
    const hasSample = buf.includes('sample.jpg');
    zipInfo = `zipBytes=${buf.length} hasPhotoJpg=${hasPhoto} hasSampleJpg=${hasSample} magic=${buf.subarray(0, 2).toString()}`;
    t.note(zipInfo);
    t.assert(buf.length > 0 && buf[0] === 0x50 && buf[1] === 0x4b, `converted-images.zip has PK zip magic (${zipInfo})`);
    t.assert(hasPhoto && hasSample, `ZIP contains both converted entries photo.jpg + sample.jpg (${zipInfo})`);
  } catch (e) {
    t.note(`zip read failed (${zipPath}): ${e.message}`);
    t.assert(false, `could read converted-images.zip at ${zipPath}: ${e.message}`);
  }
}
