import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /Batch Images/i.test(h), `heading is Batch Images: ${h}`);

  const controls0 = await t.page.evaluate(() => {
    const fileInputs = [...document.querySelectorAll('input[type="file"]')].map((e) => ({
      name: e.getAttribute('name'), id: e.id, multiple: e.multiple, accept: e.getAttribute('accept') || '',
    }));
    const selects = [...document.querySelectorAll('select')].map((e) => ({
      name: e.getAttribute('name'), id: e.id,
      options: [...e.options].map((o) => o.value),
      value: e.value,
    }));
    const numbers = [...document.querySelectorAll('input[type="number"]')].map((e) => ({
      name: e.getAttribute('name'), id: e.id, value: e.value,
    }));
    const buttons = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    return { fileInputs, selects, numbers, buttons };
  });
  t.note(`controls0: ${JSON.stringify(controls0)}`);
  t.assert(controls0.fileInputs.length > 0, 'file input present');
  t.assert(controls0.fileInputs.some((f) => f.multiple), 'file input allows multiple files');
  t.assert(controls0.buttons.some((b) => /Batch Images/i.test(b)), `primary Batch Images button present: ${controls0.buttons.join(' | ')}`);
  t.assert(controls0.selects.some((s) => s.options.includes('resize')), 'mode select with resize option present');
  t.assert(controls0.selects.some((s) => s.options.includes('png') && s.options.includes('webp')), 'format select present');

  // PRIMARY CUSTOM ACTION: upload two own fixture images of different formats/sizes
  // sample.png is 480x300, photo.jpg is 320x200 (both 1.6 aspect)
  await t.uploadFirst(['sample.png', 'photo.jpg']);
  await t.page.waitForTimeout(1200);

  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after-upload excerpt: ${afterUpload.replace(/\s+/g, ' ').slice(0, 800)}`);
  t.assert(/2 files|2 images/i.test(afterUpload), 'uploaded 2 files shown in UI');
  const fileInputVal = await t.page.locator('input[type="file"]').first().inputValue().catch(() => '');
  t.note(`file input value: ${fileInputVal}`);
  t.assert(/sample\.png/i.test(fileInputVal), `first uploaded file is sample.png (value=${fileInputVal})`);

  // Custom non-default settings: mode=resize (default convert), format=png (default webp), width=200 (default 1600), quality=90
  let modeOk = false, formatOk = false, widthOk = false;
  try { await t.fill('mode', 'resize'); modeOk = true; } catch (e) { t.note(`fill mode failed: ${e.message}`); }
  if (!modeOk) {
    // fallback: select that contains a 'resize' option
    const idx = controls0.selects.findIndex((s) => s.options.includes('resize'));
    if (idx >= 0) { await t.page.locator('select').nth(idx).selectOption('resize'); modeOk = true; }
  }
  try { await t.fill('format', 'png'); formatOk = true; } catch (e) { t.note(`fill format failed: ${e.message}`); }
  if (!formatOk) {
    const idx = controls0.selects.findIndex((s) => s.options.includes('png') && s.options.includes('webp'));
    if (idx >= 0) { await t.page.locator('select').nth(idx).selectOption('png'); formatOk = true; }
  }
  try { await t.fill('width', '200'); widthOk = true; } catch (e) { t.note(`fill width failed: ${e.message}`); }
  if (!widthOk) {
    // fallback: number input whose current value is 1600 (the width field), else last number
    const nums = t.page.locator('input[type="number"]');
    const count = await nums.count();
    for (let i = 0; i < count; i++) {
      const v = await nums.nth(i).inputValue().catch(() => '');
      t.note(`number[${i}]=${v}`);
      if (v === '1600') { await nums.nth(i).fill('200'); widthOk = true; break; }
    }
    if (!widthOk && count) { await nums.last().fill('200'); widthOk = true; }
  }
  try { await t.fill('quality', '90'); } catch (e) { t.note(`fill quality failed (non-fatal): ${e.message}`); }

  const ctrlVals = await t.page.evaluate(() =>
    [...document.querySelectorAll('select, input[type="number"]')].map((el) => `${el.name || el.id}:${el.tagName}:${el.value}`).join(' | ')
  ).catch(() => '');
  t.note(`controls after set: ${ctrlVals}`);
  t.assert(modeOk && /resize/i.test(ctrlVals), `mode control set to resize (controls=${ctrlVals})`);
  t.assert(formatOk && /(^|:)png|png/i.test(ctrlVals) && /png/i.test(ctrlVals), `format control set to png (controls=${ctrlVals})`);
  t.assert(widthOk && /(^|[^0-9])200([^0-9]|$)/.test(ctrlVals), `width control set to 200 (controls=${ctrlVals})`);

  // Run the primary action the way a customer would
  await t.clickButton(/Batch Images/i);
  t.note('clicked Batch Images');

  // Poll until output reflects OUR custom input (2 images -> PNG), avoiding placeholder/default WEBP false-positives
  let out = '', err = '', bodyAfter = '';
  for (let i = 0; i < 60; i++) {
    out = await t.outputText().catch(() => '');
    err = await t.errorText().catch(() => '');
    bodyAfter = await t.page.locator('body').innerText().catch(() => '');
    if (err) break;
    if (/Converted 2 image\(s\) to PNG/i.test(out) || /Converted 2 image\(s\) to PNG/i.test(bodyAfter)) break;
    if (t.downloads && t.downloads.length) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`outputHook: ${out}`);
  t.note(`error: ${err}`);
  const outIdx = bodyAfter.toLowerCase().indexOf('converted');
  t.note(`bodyAfter around converted: ${outIdx >= 0 ? bodyAfter.slice(outIdx, outIdx + 300) : bodyAfter.slice(0, 500)}`);
  const combined = `${out}\n${bodyAfter}`;
  t.assert(!err, `no tool error (err=${err})`);
  t.assert(/Converted 2 image\(s\) to PNG/i.test(combined), `output confirms 2 images converted to PNG: ${combined.match(/Converted 2[^\n]*/)?.[0] || '(missing)'}`);

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  t.assert(clicked, 'download link present and clickable');

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, `at least one download captured: ${JSON.stringify(dl)}`);
  t.assert(dl.some((d) => d.bytes > 500), `download non-empty bytes>500: ${JSON.stringify(dl)}`);
  t.assert(dl.some((d) => d.magic === 'zip'), `batch download is ZIP: ${JSON.stringify(dl.map((d) => d.magic))}`);
  t.assert(dl.some((d) => /converted-images\.zip/i.test(d.name)), `download named converted-images.zip: ${JSON.stringify(dl.map((d) => d.name))}`);

  // Semantic check inside the stored ZIP: parse local headers, verify PNG entries are resized to width 200
  const zipName = (dl.find((d) => /converted-images\.zip/i.test(d.name)) || dl[0])?.name || 'converted-images.zip';
  const zipPath = path.join(process.cwd(), '.scratch', 'downloads', 'batch-images', zipName);
  try {
    const buf = fs.readFileSync(zipPath);
    t.assert(buf.length > 0 && buf[0] === 0x50 && buf[1] === 0x4b, `zip has PK magic bytes=${buf.length}`);
    const entries = [];
    let off = 0;
    while (off + 30 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) {
      const compSize = buf.readUInt32LE(off + 18);
      const nameLen = buf.readUInt16LE(off + 26);
      const extraLen = buf.readUInt16LE(off + 28);
      const name = buf.subarray(off + 30, off + 30 + nameLen).toString('utf8');
      const dataStart = off + 30 + nameLen + extraLen;
      const data = buf.subarray(dataStart, dataStart + compSize);
      const isPng = data.length > 24 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47;
      const w = isPng ? data.readUInt32BE(16) : -1;
      const hgt = isPng ? data.readUInt32BE(20) : -1;
      entries.push({ name, bytes: compSize, isPng, w, hgt });
      off = dataStart + compSize;
    }
    t.note(`zip entries parsed: ${JSON.stringify(entries)}`);
    t.assert(entries.length === 2, `zip has exactly 2 entries (got ${entries.length})`);
    const names = entries.map((e) => e.name).sort().join(',');
    t.assert(/photo\.png/.test(names) && /sample\.png/.test(names), `zip entries are photo.png + sample.png (got ${names})`);
    t.assert(entries.every((e) => e.isPng), `every zip entry is PNG data: ${JSON.stringify(entries)}`);
    // Resized to width 200; originals were 480 and 320 wide, aspect 1.6 -> height 125 for both
    t.assert(entries.every((e) => e.w === 200), `every entry resized to width 200 (got ${entries.map((e) => e.w).join(',')})`);
    t.assert(entries.every((e) => e.hgt === 125), `every entry height 125 preserving aspect (got ${entries.map((e) => e.hgt).join(',')})`);
  } catch (e) {
    t.note(`zip read/parse failed (${zipPath}): ${e.message}`);
    t.assert(false, `could read/parse zip at ${zipPath}: ${e.message}`);
  }
}
