import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);
  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/PDF Margins/i.test(heading), `heading is PDF Margins: ${heading}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose file/i.test(body0), 'Choose file control present');
  t.assert(/Margin \(mm\)/i.test(body0), 'Margin (mm) label present');
  t.assert(/PDF Margins/.test(body0), 'PDF Margins action present in page text');

  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, `file input present (count=${fileInputCount})`);

  const marginCount = await t.page.locator('input[name="margin"]').count();
  t.assert(marginCount >= 1, `margin number field present name=margin (count=${marginCount})`);
  const defaultMargin = await t.page.locator('input[name="margin"]').first().inputValue().catch(() => '');
  t.note(`default margin=${defaultMargin}`);
  t.assert(defaultMargin === '10', `default margin is 10 (got ${defaultMargin})`);

  const actionBtnCount = await t.page.getByRole('button', { name: /PDF Margins/i }).count().catch(() => 0);
  t.assert(actionBtnCount > 0, `PDF Margins button found (count=${actionBtnCount})`);

  // PRIMARY real use case (custom, not Try sample alone):
  // Upload the 2-page fixture PDF (595x842) and add a distinctive 25 mm
  // margin for binding. 25mm *72/25.4 = 70.866pt -> meta "Added 71 pt",
  // and each page grows by 2*70.866 = 141.73pt in each dimension.
  // Default 10mm would give 28pt, so 71pt proves the custom value was used.
  const CUSTOM_MARGIN = '25';
  const EXPECTED_PT = 71; // Math.round(25*72/25.4)
  const EXPECTED_W = 595 + 2 * (25 * 72 / 25.4); // 736.73
  const EXPECTED_H = 842 + 2 * (25 * 72 / 25.4); // 983.73

  await t.uploadFirst(['sample.pdf']);
  await t.page.waitForTimeout(800);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/sample\.pdf/.test(afterUpload), 'uploaded sample.pdf is shown after upload');

  await t.fill('margin', CUSTOM_MARGIN);
  await t.page.waitForTimeout(300);
  const filledVal = await t.page.locator('input[name="margin"]').first().inputValue().catch(() => '');
  t.note(`filled margin=${filledVal}`);
  t.assert(filledVal === CUSTOM_MARGIN, `margin holds custom ${CUSTOM_MARGIN} (got ${filledVal})`);

  // Run the tool the way a customer would.
  await t.clickButton(/PDF Margins/i);

  // Poll until output reflects OUR custom input (71pt / 25mm), not placeholder/default.
  let combined = '';
  let gotResult = false;
  for (let i = 0; i < 90; i++) {
    combined = await t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      const m = document.querySelector('[data-wb-meta]');
      const body = document.body ? document.body.innerText : '';
      return `${m ? m.textContent || '' : ''} ${o ? o.textContent || '' : ''} ${body}`;
    }).catch(() => '');
    if (/Added 71 pt margins around 2 page\(s\)/i.test(combined)) { gotResult = true; break; }
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { t.note(`error during wait: ${errNow}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`polled gotResult=${gotResult} combinedSnippet=${String(combined).replace(/\s+/g, ' ').slice(0, 500)}`);
  t.assert(gotResult, 'margins produced result for custom 25mm (Added 71 pt meta appeared)');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error after PDF Margins${err ? ': ' + err : ''}`);

  const outText = await t.outputText().catch(() => '');
  t.note(`outputText=${(outText || '').slice(0, 300)}`);
  t.assert(/Added 71 pt margins around 2 page\(s\)/.test(combined), `output reports Added 71 pt margins around 2 page(s) for 25mm`);
  t.assert(!/Added 28 pt margins/.test(combined), 'output does not report default 10mm/28pt result (custom value used)');

  const downloadLinkCount = await t.page.getByRole('link', { name: /Download/i }).count().catch(() => 0);
  t.assert(downloadLinkCount > 0, 'Download link present after PDF Margins');

  const clicked = await t.clickDownloadLink(/Download/i);
  t.assert(clicked, 'download link clicked');
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (!dl.length) return;

  t.assert(dl[0].name === 'sample-margined.pdf', `download named sample-margined.pdf (got ${dl[0].name})`);
  t.assert(dl[0].bytes > 500, `download non-empty >500 bytes (${dl[0].bytes}b)`);
  t.assert(dl[0].magic === 'pdf', `download magic is pdf (${dl[0].magic})`);

  // Semantic verification of downloaded PDF bytes: page size must grow by
  // 2*25mm in both dimensions, page count preserved at 2.
  const dest = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-margins', dl[0].name);
  const buf = fs.readFileSync(dest);
  t.assert(buf.subarray(0, 4).toString() === '%PDF', 'downloaded file starts with %PDF');

  let parsedOk = false;
  try {
    const { PDFDocument } = await import('pdf-lib');
    const doc = await PDFDocument.load(buf);
    const pages = doc.getPages();
    t.assert(pages.length === 2, `parsed output page count = 2 (got ${pages.length})`);
    for (let i = 0; i < pages.length; i++) {
      const { width, height } = pages[i].getSize();
      t.note(`page ${i + 1}: ${width.toFixed(2)} x ${height.toFixed(2)} expected ~${EXPECTED_W.toFixed(2)} x ${EXPECTED_H.toFixed(2)}`);
      t.assert(Math.abs(width - EXPECTED_W) < 1.5, `page ${i + 1} width grew by 25mm each side (~${EXPECTED_W.toFixed(1)}, got ${width.toFixed(2)})`);
      t.assert(Math.abs(height - EXPECTED_H) < 1.5, `page ${i + 1} height grew by 25mm each side (~${EXPECTED_H.toFixed(1)}, got ${height.toFixed(2)})`);
      // Guard against default 10mm (width would be ~651.6) or no-margin (595)
      t.assert(width > 700, `page ${i + 1} width >700 proves custom margin beyond default/no-margin (got ${width.toFixed(2)})`);
    }
    parsedOk = true;
  } catch (e) {
    t.note(`pdf-lib parse failed: ${String(e).slice(0, 300)}`);
    t.assert(false, `pdf-lib semantic parse of download failed: ${String(e).slice(0, 200)}`);
  }
  if (!parsedOk) {
    // Fallback: MediaBox regex on raw bytes
    const raw = buf.toString('latin1');
    const boxes = [...raw.matchAll(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/g)];
    t.note(`MediaBox fallback count=${boxes.length} ${JSON.stringify(boxes.slice(0, 3))}`);
    t.assert(boxes.length >= 2, 'MediaBox entries present for 2 pages (fallback)');
  }

  await t.screenshot();
}
