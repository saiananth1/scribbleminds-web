import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Images to PDF/i.test(heading), `heading mentions Images to PDF: ${heading}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose images/.test(bodyText), 'Choose images control present');
  t.assert(/drop images here/i.test(bodyText), 'drop images hint present');
  t.assert(/Paper size/.test(bodyText), 'Paper size control present');
  t.assert((await t.page.getByRole('button', { name: 'Choose images' }).count()) > 0, 'Choose images button found');
  t.assert((await t.page.locator('input[type="file"]').count()) > 0, 'file input present');

  // Primary real use case: upload TWO distinct-aspect custom fixtures
  // sample.png 480x300 (wide), sample2.png 300x220 (taller aspect)
  await t.uploadFirst(['sample.png', 'sample2.png']);

  // Poll until list reflects OUR two files (not placeholder)
  let listText = '';
  for (let i = 0; i < 40; i++) {
    listText = await t.page.locator('[data-list]').first().innerText().catch(() => '');
    if (/sample\.png/.test(listText) && /sample2\.png/.test(listText)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`list after upload: ${listText.replace(/\s+/g, ' ').slice(0, 300)}`);
  t.assert(/sample\.png/.test(listText), 'list shows sample.png after upload');
  t.assert(/sample2\.png/.test(listText), 'list shows sample2.png after upload');
  const idxSample0 = listText.indexOf('sample.png');
  const idxSample2_0 = listText.indexOf('sample2.png');
  t.assert(idxSample0 >= 0 && idxSample2_0 > idxSample0, 'initial order is sample.png then sample2.png');

  const previewCount = await t.page.getByRole('img', { name: /Preview of sample\.png/i }).count().catch(() => 0);
  t.assert(previewCount > 0, `preview thumbnail for sample.png present (count=${previewCount})`);

  // Status should reflect 2 files / 50 MB limit (poll briefly)
  let statusText = '';
  for (let i = 0; i < 20; i++) {
    statusText = await t.page.locator('[data-status]').first().innerText().catch(() => '');
    if (/of 50 MB/.test(statusText)) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`status after upload: ${statusText}`);
  t.assert(/2/.test(statusText), 'status mentions 2 images/files');
  t.assert(/of 50 MB/.test(statusText), 'status shows of 50 MB limit');

  // Custom action 1: reorder sample2.png to first page
  const moveBtn = t.page.getByRole('button', { name: /Move sample2\.png up/i });
  const moveCount = await moveBtn.count().catch(() => 0);
  t.assert(moveCount > 0, 'Move sample2.png up button present');
  if (moveCount > 0) {
    await moveBtn.first().click();
    let after = '';
    for (let i = 0; i < 20; i++) {
      after = await t.page.locator('[data-list]').first().innerText().catch(() => '');
      const a = after.indexOf('sample2.png');
      const b = after.indexOf('sample.png');
      if (a >= 0 && b >= 0 && a < b) break;
      await t.page.waitForTimeout(400);
    }
    t.note(`list after move up: ${after.replace(/\s+/g, ' ').slice(0, 300)}`);
    t.assert(after.indexOf('sample2.png') >= 0 && after.indexOf('sample.png') > after.indexOf('sample2.png'),
      'after Move up, sample2.png is first in order');
  }

  // Custom action 2: explicit paper + margin choices (Fit + Small)
  try {
    await t.page.locator('select[data-paper]').first().selectOption('fit');
    t.note('selected Paper size=fit');
    t.assert(true, 'selected Paper size fit');
  } catch (e) {
    t.note(`paper select failed: ${e.message}`);
    t.assert(false, `selected Paper size fit (${e.message})`);
  }
  try {
    await t.page.locator('select[data-fit-margin]').first().selectOption('small');
    t.note('selected Margins=small');
    t.assert(true, 'selected Margins small');
  } catch (e) {
    t.note(`margin select failed: ${e.message}`);
    t.assert(false, `selected Margins small (${e.message})`);
  }
  await t.page.waitForTimeout(400);

  // Create PDF button should be enabled with images queued
  const createBtn = t.page.getByRole('button', { name: /Create PDF/i }).first();
  const createCount = await createBtn.count().catch(() => 0);
  t.assert(createCount > 0, 'Create PDF button present');
  if (createCount > 0) {
    const disabled = await createBtn.isDisabled().catch(() => null);
    t.assert(disabled === false, `Create PDF enabled after upload (disabled=${disabled})`);
  }

  // Run tool the way a customer would
  await t.clickButton(/Create PDF/i);

  // Poll specifically for OUR result: Download PDF blob link, not generic settled
  let hasDownload = false;
  let errText = '';
  for (let i = 0; i < 60; i++) {
    errText = await t.errorText().catch(() => '');
    if (errText) break;
    const links = t.page.getByRole('link', { name: /Download PDF/i });
    const c = await links.count().catch(() => 0);
    if (c > 0) {
      const href = await links.first().getAttribute('href').catch(() => '');
      if (href && href.startsWith('blob:')) { hasDownload = true; break; }
    }
    await t.page.waitForTimeout(700);
  }
  // Fallback to harness settled check for noting
  const settled = hasDownload ? { kind: 'output' } : await t.waitSettled(5000);
  t.note(`settled/poll: hasDownload=${hasDownload} kind=${settled.kind} err=${errText}`);
  t.assert(hasDownload, 'Download PDF blob link appeared after Create PDF (poll)');
  t.assert(settled.kind === 'output', 'create produced output (settled=output)');
  errText = await t.errorText().catch(() => '');
  // errorText may pick unrelated empty alert; also check visible alert text
  const alertText = await t.page.locator('[role="alert"]').first().innerText().catch(() => '');
  t.note(`errorText=${errText} alert=${alertText}`);
  t.assert(!/must be|exceeds|could not be opened|Choose up to/i.test(alertText || ''), 'no tool error alert after Create PDF');

  const downloadLinkCount = await t.page.getByRole('link', { name: /Download PDF/i }).count().catch(() => 0);
  t.assert(downloadLinkCount > 0, 'Download PDF link present after create');

  await t.clickDownloadLink(/Download PDF/i);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (dl.length) {
    t.assert(dl[0].name === 'images.pdf', `download named images.pdf (got ${dl[0].name})`);
    t.assert(dl[0].bytes > 1000, `download non-empty >1000 bytes (${dl[0].bytes}b)`);
    t.assert(dl[0].magic === 'pdf', `download magic is pdf (${dl[0].magic})`);

    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'images-to-pdf', dl[0].name);
    const buf = fs.readFileSync(dest);
    const text = buf.toString('latin1');
    t.assert(text.startsWith('%PDF-'), 'PDF header %PDF- present');

    const dctCount = (text.match(/DCTDecode/g) || []).length;
    t.note(`DCTDecode count=${dctCount}`);
    t.assert(dctCount >= 2, `PDF embeds >=2 JPEG images via DCTDecode (got ${dctCount})`);

    const imgCount = (text.match(/\/Subtype\s*\/Image/g) || []).length;
    t.note(`Subtype/Image count=${imgCount}`);
    t.assert(imgCount >= 2, `PDF contains >=2 image XObjects (got ${imgCount})`);

    // pdf-lib puts page dicts in a FlateDecode object stream — inflate streams to read them
    let plain = text;
    for (const m of buf.toString('latin1').matchAll(/stream\r?\n([\s\S]*?)endstream/g)) {
      try {
        const inflated = zlib.inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1');
        if (/MediaBox|\/Count|Kids/.test(inflated)) plain += '\n' + inflated;
      } catch {}
    }
    t.note(`inflated plain snippet: ${plain.slice(plain.indexOf('/Type /Pages') >= 0 ? plain.indexOf('/Type /Pages') : 0, (plain.indexOf('/Type /Pages') >= 0 ? plain.indexOf('/Type /Pages') : 0) + 200)}`);
    const pageCountMatch = plain.match(/\/Type\s*\/Pages[\s\S]{0,200}?\/Count\s+(\d+)/);
    t.note(`Pages Count match: ${pageCountMatch ? pageCountMatch[0].slice(0, 120) : 'none'}`);
    t.assert(pageCountMatch && pageCountMatch[1] === '2', 'PDF Pages /Count is 2 (one page per image)');

    // Image XObject dimensions in file order prove reorder: first embedded image
    // should be sample2.png (300x220), second sample.png (480x300)
    const imgDims = [...text.matchAll(/\/Width\s+(\d+)\s*\/Height\s+(\d+)/g)].map(m => `${m[1]}x${m[2]}`);
    t.note(`image XObject dims in order: ${imgDims.join(', ')}`);
    t.assert(imgDims[0] === '300x220' && imgDims[1] === '480x300', 'embedded image order is 300x220 (sample2) then 480x300 (sample) — reorder honoured');

    // MediaBox order semantic check: sample2 (300x220, taller aspect) was moved first,
    // so with Fit+Small margins its page should be taller than sample.png (480x300) page.
    const boxes = [...plain.matchAll(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/g)]
      .map(m => [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]), parseFloat(m[4])]);
    t.note(`MediaBoxes: ${JSON.stringify(boxes)}`);
    t.assert(boxes.length >= 2, `PDF has >=2 MediaBox entries (got ${boxes.length})`);
    if (boxes.length >= 2) {
      const [b1, b2] = boxes;
      const h1 = b1[3] - b1[1], w1 = b1[2] - b1[0];
      const h2 = b2[3] - b2[1], w2 = b2[2] - b2[0];
      t.note(`box1 ${w1}x${h1} box2 ${w2}x${h2}`);
      t.assert(h1 > h2 + 20, `first page (sample2.png after reorder) taller than second (${h1} vs ${h2})`);
      t.assert(w1 > 500 && w2 > 500, `page widths >500pt from Fit scaling (${w1}, ${w2})`);
    }
  }
}
