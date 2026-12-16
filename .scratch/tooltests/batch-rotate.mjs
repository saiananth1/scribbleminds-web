import fs from 'node:fs';
import path from 'node:path';

function pngDims(buf) {
  if (!buf || buf.length < 24) return null;
  if (!(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

function jpegDims(buf) {
  if (!buf || buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let off = 2;
  while (off + 9 < buf.length) {
    if (buf[off] !== 0xff) { off++; continue; }
    const marker = buf[off + 1];
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) { off += 2; continue; }
    const len = buf.readUInt16BE(off + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { h: buf.readUInt16BE(off + 5), w: buf.readUInt16BE(off + 7), marker: marker.toString(16) };
    }
    off += 2 + len;
  }
  return null;
}

function parseStoredZip(buf) {
  const entries = [];
  let off = 0;
  while (off + 30 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) {
    const compSize = buf.readUInt32LE(off + 18);
    const nameLen = buf.readUInt16LE(off + 26);
    const extraLen = buf.readUInt16LE(off + 28);
    const name = buf.subarray(off + 30, off + 30 + nameLen).toString('utf8');
    const dataStart = off + 30 + nameLen + extraLen;
    const data = buf.subarray(dataStart, dataStart + compSize);
    entries.push({ name, data });
    off = dataStart + compSize;
  }
  return entries;
}

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /Batch Rotate/i.test(h), `heading is Batch Rotate: ${h}`);

  const controls = await t.page.evaluate(() => {
    const fileInputs = [...document.querySelectorAll('input[type="file"]')].map((e) => ({
      name: e.getAttribute('name'), multiple: e.multiple, accept: e.getAttribute('accept') || '',
    }));
    const selects = [...document.querySelectorAll('select')].map((e) => ({
      name: e.getAttribute('name'), options: [...e.options].map((o) => o.value), value: e.value,
    }));
    const numbers = [...document.querySelectorAll('input[type="number"]')].map((e) => ({
      name: e.getAttribute('name'), value: e.value,
    }));
    const buttons = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    return { fileInputs, selects, numbers, buttons };
  });
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.fileInputs.length > 0, 'file input present');
  t.assert(controls.fileInputs.some((f) => f.multiple), 'file input allows multiple files (batch)');
  t.assert(controls.buttons.some((b) => /Batch Rotate/i.test(b)), `primary Batch Rotate button present: ${controls.buttons.join(' | ')}`);
  t.assert(
    controls.selects.some((s) => s.options.includes('horizontal') && s.options.includes('vertical') && s.options.includes('none')),
    `flip select offers none/horizontal/vertical: ${JSON.stringify(controls.selects)}`,
  );
  t.assert(controls.numbers.some((n) => n.name === 'degrees'), `degrees number field present: ${JSON.stringify(controls.numbers)}`);

  // Record fixture dimensions BEFORE upload (Node side) to compute expected rotated size.
  const fixDir = path.join(process.cwd(), '.scratch', 'fixtures');
  const sampleDims = pngDims(fs.readFileSync(path.join(fixDir, 'sample.png')));
  const sample2Dims = pngDims(fs.readFileSync(path.join(fixDir, 'sample2.png')));
  const photoDims = jpegDims(fs.readFileSync(path.join(fixDir, 'photo.jpg')));
  t.note(`fixture dims sample=${JSON.stringify(sampleDims)} sample2=${JSON.stringify(sample2Dims)} photo=${JSON.stringify(photoDims)}`);
  t.assert(!!sampleDims && !!sample2Dims && !!photoDims, 'fixture dimensions readable (png/png/jpeg)');

  // PRIMARY CUSTOM ACTION: upload my own three images (not Try sample alone).
  await t.uploadFirst(['sample.png', 'sample2.png', 'photo.jpg']);
  await t.page.waitForTimeout(1000);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after-upload 3-files=${/3 files/i.test(afterUpload)}`);
  t.assert(/3 files/i.test(afterUpload), 'uploaded 3 files shown in UI');

  // Choose NON-DEFAULT rotation 270 (default 90) + horizontal flip, like a customer fixing sideways scans.
  let degOk = false;
  try { await t.fill('degrees', '270'); degOk = true; t.note('set degrees via t.fill(degrees,270)'); }
  catch (e) { t.note(`t.fill degrees failed: ${String(e).slice(0, 200)}`); }
  if (!degOk) {
    await t.page.locator('input[name="degrees"]').first().fill('270');
    degOk = true;
    t.note('set degrees via locator input[name=degrees]');
  }
  let flipOk = false;
  try { await t.fill('flip', 'horizontal'); flipOk = true; t.note('set flip via t.fill(flip,horizontal)'); }
  catch (e) { t.note(`t.fill flip failed: ${String(e).slice(0, 200)}`); }
  if (!flipOk) {
    await t.page.locator('select[name="flip"]').first().selectOption('horizontal');
    flipOk = true;
    t.note('set flip via locator select[name=flip]');
  }

  const settingsNow = await t.page.evaluate(() => ({
    degrees: document.querySelector('input[name="degrees"]')?.value ?? '',
    flip: document.querySelector('select[name="flip"]')?.value ?? '',
  })).catch(() => ({ degrees: '', flip: '' }));
  t.note(`settings now: ${JSON.stringify(settingsNow)}`);
  t.assert(settingsNow.degrees === '270', `degrees set to custom 270 (got ${settingsNow.degrees})`);
  t.assert(settingsNow.flip === 'horizontal', `flip set to custom horizontal (got ${settingsNow.flip})`);

  // Run the primary action the way a customer would.
  await t.clickButton(/Batch Rotate/i);
  t.note('clicked Batch Rotate');

  // Poll until output reflects OUR batch (3 images -> ZIP), avoiding placeholder false-positives.
  let out = '';
  let err = '';
  let bodyAfter = '';
  const started = Date.now();
  while (Date.now() - started < 45000) {
    out = await t.outputText().catch(() => '');
    err = await t.errorText().catch(() => '');
    bodyAfter = await t.page.locator('body').innerText().catch(() => '');
    if (err) break;
    if (/Transformed 3 image\(s\)/i.test(out) || /Transformed 3 image\(s\)/i.test(bodyAfter)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`outputHook: ${out.slice(0, 500)}`);
  t.note(`error: ${err}`);
  const combined = `${out}\n${bodyAfter}`;
  const match = combined.match(/Transformed[^\n]*/);
  t.note(`meta match: ${match ? match[0] : '(none)'}`);
  t.assert(!err, `no tool error (err=${err})`);
  t.assert(/Transformed 3 image\(s\)/i.test(combined), `output confirms 3 images transformed: ${match ? match[0] : '(missing)'}`);
  t.assert(/Delivered as ZIP/i.test(combined), 'output says delivered as ZIP for batch (multiple files)');

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  t.assert(clicked, 'download link present and clickable');

  for (let i = 0; i < 20 && (!t.downloads || t.downloads.length === 0); i++) {
    await t.page.waitForTimeout(500);
  }

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, `at least one download captured: ${JSON.stringify(dl)}`);
  t.assert(dl.some((d) => d.bytes > 500), `download non-empty bytes>500: ${JSON.stringify(dl)}`);
  t.assert(dl.some((d) => d.magic === 'zip'), `batch download is ZIP: ${JSON.stringify(dl.map((d) => d.magic))}`);
  t.assert(dl.some((d) => /transformed-images\.zip/i.test(d.name)), `download named transformed-images.zip: ${JSON.stringify(dl.map((d) => d.name))}`);

  // Semantic check inside ZIP: 270° rotation swaps width/height for every PNG entry.
  const zipName = dl.find((d) => /transformed-images\.zip/i.test(d.name))?.name || dl[0]?.name || 'transformed-images.zip';
  const zipPath = path.join(process.cwd(), '.scratch', 'downloads', 'batch-rotate', zipName);
  try {
    const buf = fs.readFileSync(zipPath);
    const entries = parseStoredZip(buf);
    const byName = Object.fromEntries(entries.map((e) => [e.name, e]));
    const dimsOf = (name) => (byName[name] ? pngDims(Buffer.from(byName[name].data)) : null);
    const sampleOut = dimsOf('sample-transformed.png');
    const sample2Out = dimsOf('sample2-transformed.png');
    const photoOut = dimsOf('photo-transformed.png');
    const info = `zipBytes=${buf.length} entries=${entries.map((e) => e.name).join(',')} sampleOut=${JSON.stringify(sampleOut)} sample2Out=${JSON.stringify(sample2Out)} photoOut=${JSON.stringify(photoOut)}`;
    t.note(info);
    t.assert(buf.length > 0 && buf[0] === 0x50 && buf[1] === 0x4b, `transformed-images.zip has PK zip magic (${info})`);
    t.assert(entries.length === 3, `ZIP contains exactly 3 entries (${info})`);
    t.assert(!!byName['sample-transformed.png'] && !!byName['sample2-transformed.png'] && !!byName['photo-transformed.png'], `ZIP contains sample/sample2/photo transformed PNG entries (${info})`);
    t.assert(
      sampleOut && sampleDims && sampleOut.w === sampleDims.h && sampleOut.h === sampleDims.w,
      `sample.png ${sampleDims?.w}x${sampleDims?.h} rotated 270 -> ${sampleOut?.w}x${sampleOut?.h} (dimensions swapped)`,
    );
    t.assert(
      sample2Out && sample2Dims && sample2Out.w === sample2Dims.h && sample2Out.h === sample2Dims.w,
      `sample2.png ${sample2Dims?.w}x${sample2Dims?.h} rotated 270 -> ${sample2Out?.w}x${sample2Out?.h} (dimensions swapped)`,
    );
    t.assert(
      photoOut && photoDims && photoOut.w === photoDims.h && photoOut.h === photoDims.w,
      `photo.jpg ${photoDims?.w}x${photoDims?.h} rotated 270 -> ${photoOut?.w}x${photoOut?.h} (dimensions swapped, output PNG)`,
    );
  } catch (e) {
    t.note(`zip read failed (${zipPath}): ${e.message}`);
    t.assert(false, `could read transformed-images.zip at ${zipPath}: ${e.message}`);
  }
}
