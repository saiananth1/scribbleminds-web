import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);
  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/Crop PDF Pages/i.test(heading), `heading is Crop PDF Pages: ${heading}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose PDF/i.test(body0), 'Choose PDF control present on load');
  t.assert(/Crop selected pages/i.test(body0), 'Crop selected pages action present in page text');
  t.assert(/Trim Margins|Trim margins/i.test(body0), 'Trim margins section present (margin controls appear after upload)');

  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, `file input present (count=${fileInputCount})`);

  // PRIMARY real use case (custom, not Try sample alone):
  // Upload 2-page fixture sample.pdf (595x842) and trim all sides with
  // distinctive margins Top 10%, Right 6%, Bottom 8%, Left 12% on both pages.
  // Expected kept area: width 595*0.82=487.9, height 842*0.82=690.44,
  // CropBox x~71.4 y~67.36. Defaults (0%) would leave 595x842.
  const TOP = '10', RIGHT = '6', BOTTOM = '8', LEFT = '12';
  const EXP_W = 595 * (1 - 0.06 - 0.12); // 487.9
  const EXP_H = 842 * (1 - 0.10 - 0.08); // 690.44

  await t.uploadFirst(['sample.pdf']);

  // Poll until workspace reflects OUR uploaded file (2-page checkboxes/preview), not placeholder.
  let loaded = false;
  for (let i = 0; i < 60; i++) {
    const txt = await t.page.locator('body').innerText().catch(() => '');
    const cb1 = await t.page.getByRole('checkbox', { name: 'Select page 1' }).count().catch(() => 0);
    const cb2 = await t.page.getByRole('checkbox', { name: 'Select page 2' }).count().catch(() => 0);
    if (/sample\.pdf/.test(txt) && cb1 > 0 && cb2 > 0) { loaded = true; break; }
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { t.note(`error during upload wait: ${errNow}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(loaded, 'workspace loaded sample.pdf with Select page 1 and Select page 2 checkboxes');

  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`afterUpload snippet: ${String(afterUpload).replace(/\s+/g, ' ').slice(0, 600)}`);
  t.assert(/2 pages|2 of 2|Page 1/.test(afterUpload), 'after upload page shows 2-page document');
  const topSpinCount = await t.page.getByRole('spinbutton', { name: 'Top (%)' }).count().catch(() => 0);
  t.assert(topSpinCount > 0, `Top (%) margin spinbutton present after upload (count=${topSpinCount})`);

  // Select both pages (public route starts unchecked).
  for (const name of ['Select page 1', 'Select page 2']) {
    const box = t.page.getByRole('checkbox', { name });
    const isChecked = await box.isChecked().catch(() => false);
    if (!isChecked) await box.check().catch(async () => { await box.press('Space'); });
    const nowChecked = await box.isChecked().catch(() => false);
    t.assert(nowChecked, `${name} is checked`);
  }

  // Fill distinctive custom margins via labelled spinbuttons (customer drives controls directly).
  await t.page.getByRole('spinbutton', { name: 'Top (%)' }).fill(TOP);
  await t.page.getByRole('spinbutton', { name: 'Right (%)' }).fill(RIGHT);
  await t.page.getByRole('spinbutton', { name: 'Bottom (%)' }).fill(BOTTOM);
  await t.page.getByRole('spinbutton', { name: 'Left (%)' }).fill(LEFT);
  await t.page.waitForTimeout(400);

  for (const [label, val] of [['Top (%)', TOP], ['Right (%)', RIGHT], ['Bottom (%)', BOTTOM], ['Left (%)', LEFT]]) {
    const got = await t.page.getByRole('spinbutton', { name: label }).inputValue().catch(() => '');
    t.note(`${label}=${got}`);
    t.assert(got === val, `${label} holds custom ${val} (got ${got})`);
  }

  // Poll until summary / guide reflect OUR custom margins, not default 0%.
  let summary = '';
  let maskVisible = false;
  for (let i = 0; i < 40; i++) {
    summary = await t.page.locator('[data-crop-summary]').first().innerText().catch(() => '');
    maskVisible = await t.page.locator('[data-crop-mask]').first().isVisible().catch(() => false);
    if (/Will crop 2 of 2 pages by 10% top, 6% right, 8% bottom, 12% left/i.test(summary) && maskVisible) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`summary=${summary} maskVisible=${maskVisible}`);
  t.assert(/Will crop 2 of 2 pages by 10% top, 6% right, 8% bottom, 12% left/i.test(summary),
    `pre-run summary reflects custom margins: ${summary}`);
  t.assert(maskVisible, 'crop guide mask visible after entering custom margins');

  const kept = await t.page.locator('[data-crop-kept]').first().innerText().catch(() => '');
  t.note(`kept=${kept}`);
  // Kept width should be 82% (100-12-6)
  t.assert(/82% wide/.test(kept), `kept-area readout shows 82% wide (got: ${kept})`);

  // Run the tool the way a customer would.
  await t.clickButton(/Crop selected pages/i);

  // Poll until result reflects OUR crop (applied text + download link), not placeholder.
  let gotResult = false;
  let applied = '';
  let bodyAfter = '';
  for (let i = 0; i < 90; i++) {
    bodyAfter = await t.page.locator('body').innerText().catch(() => '');
    applied = await t.page.locator('[data-crop-applied]').first().innerText().catch(() => '');
    const dlCount = await t.page.getByRole('link', { name: /Download PDF/i }).count().catch(() => 0);
    if (/Cropped 2 pages by 10% top/i.test(applied) && dlCount > 0) { gotResult = true; break; }
    if (/Your PDF is ready to download/i.test(bodyAfter) && dlCount > 0 && /10% top/.test(applied + bodyAfter)) { gotResult = true; break; }
    const errNow = await t.errorText().catch(() => '');
    if (errNow && /ready/i.test(bodyAfter) === false) { t.note(`error during crop wait: ${errNow}`); /* keep polling a bit */ }
    await t.page.waitForTimeout(500);
  }
  t.note(`gotResult=${gotResult} applied=${applied} bodySnippet=${String(bodyAfter).replace(/\s+/g, ' ').slice(0, 800)}`);
  t.assert(gotResult, 'crop produced result for custom margins (applied text + Download PDF link)');
  t.assert(/Cropped 2 pages by 10% top/.test(applied), `applied readout confirms Cropped 2 pages by 10% top (got: ${applied})`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error after Crop selected pages${err ? ': ' + err : ''}`);

  const clicked = await t.clickDownloadLink(/Download PDF/i);
  t.assert(clicked, 'Download PDF link clicked');
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (!dl.length) return;

  t.assert(dl[0].name === 'sample-cropped.pdf', `download named sample-cropped.pdf (got ${dl[0].name})`);
  t.assert(dl[0].bytes > 500, `download non-empty >500 bytes (${dl[0].bytes}b)`);
  t.assert(dl[0].magic === 'pdf', `download magic is pdf (${dl[0].magic})`);

  // Semantic verification of downloaded PDF bytes with pdf-lib.
  const dest = path.join(process.cwd(), '.scratch', 'downloads', 'crop-pdf-pages', dl[0].name);
  const buf = fs.readFileSync(dest);
  t.assert(buf.subarray(0, 4).toString() === '%PDF', 'downloaded file starts with %PDF');

  let parsedOk = false;
  try {
    const { PDFDocument } = await import('pdf-lib');
    const doc = await PDFDocument.load(buf);
    const pages = doc.getPages();
    t.assert(pages.length === 2, `parsed output page count = 2 (got ${pages.length})`);
    for (let i = 0; i < pages.length; i++) {
      const cb = pages[i].getCropBox();
      t.note(`page ${i + 1} CropBox x=${cb.x.toFixed(2)} y=${cb.y.toFixed(2)} w=${cb.width.toFixed(2)} h=${cb.height.toFixed(2)} expected w~${EXP_W.toFixed(1)} h~${EXP_H.toFixed(1)}`);
      t.assert(Math.abs(cb.width - EXP_W) < 2, `page ${i + 1} crop width ~${EXP_W.toFixed(1)} (got ${cb.width.toFixed(2)}) proving 12%L+6%R custom trim`);
      t.assert(Math.abs(cb.height - EXP_H) < 2, `page ${i + 1} crop height ~${EXP_H.toFixed(1)} (got ${cb.height.toFixed(2)}) proving 10%T+8%B custom trim`);
      t.assert(Math.abs(cb.x - 71.4) < 2, `page ${i + 1} crop x ~71.4 left inset (got ${cb.x.toFixed(2)})`);
      t.assert(cb.width < 560 && cb.height < 760, `page ${i + 1} visibly smaller than original 595x842 (w=${cb.width.toFixed(1)} h=${cb.height.toFixed(1)})`);
    }
    parsedOk = true;
  } catch (e) {
    t.note(`pdf-lib parse failed: ${String(e).slice(0, 300)}`);
    t.assert(false, `pdf-lib semantic parse of download failed: ${String(e).slice(0, 200)}`);
  }
  if (!parsedOk) {
    const raw = buf.toString('latin1');
    const boxes = [...raw.matchAll(/\/CropBox\s*\[\s*([\d.\-]+)\s+([\d.\-]+)\s+([\d.\-]+)\s+([\d.\-]+)\s*\]/g)];
    t.note(`CropBox fallback count=${boxes.length} ${JSON.stringify(boxes.slice(0, 3))}`);
    t.assert(boxes.length >= 1, 'CropBox entries present (fallback)');
  }

  await t.screenshot();
}
