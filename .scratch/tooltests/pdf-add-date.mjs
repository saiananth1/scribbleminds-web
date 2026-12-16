import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Stamp Today Date on PDF Pages/i.test(heading), `heading is Stamp Today Date on PDF Pages: ${heading}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose PDF/.test(bodyText), 'Choose PDF control present');
  t.assert(/Date label/.test(bodyText), 'Date label control present');
  t.assert(/Stamp Date/.test(bodyText), 'Stamp Date action present in page text');

  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, `file input present (count=${fileInputCount})`);
  const textCount = await t.page.locator('input[name="text"], textarea[name="text"]').count();
  t.assert(textCount >= 1, `date label text field present name=text (count=${textCount})`);
  const stampBtnCount = await t.page.getByRole('button', { name: /Stamp Date/i }).count().catch(() => 0);
  t.assert(stampBtnCount > 0, `Stamp Date button found (count=${stampBtnCount})`);

  // PRIMARY real use case (custom, not Try sample alone):
  // Upload the 2-page fixture and stamp a distinctive custom date 2027-01-29
  // (default in registry is 2026-12-12, so this proves the custom value is used).
  const CUSTOM_DATE = '2027-01-29';
  await t.uploadFirst(['sample.pdf']);
  await t.page.waitForTimeout(800);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/sample\.pdf/.test(afterUpload), 'uploaded sample.pdf is shown after upload');

  await t.fill('text', CUSTOM_DATE);
  await t.page.waitForTimeout(300);
  const filledVal = await t.page.locator('input[name="text"], textarea[name="text"]').first().inputValue().catch(() => '');
  t.note(`filled text=${filledVal}`);
  t.assert(filledVal === CUSTOM_DATE, `date label holds custom ${CUSTOM_DATE} (got ${filledVal})`);

  // Run the tool the way a customer would.
  await t.clickButton(/Stamp Date/i);

  // [data-wb-output] may hold placeholder text, so poll for real result.
  let settledOutput = '';
  let gotResult = false;
  for (let i = 0; i < 90; i++) {
    settledOutput = await t.outputText().catch(() => '');
    // also check meta element if present
    const combined = await t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      const m = document.querySelector('[data-wb-meta]');
      return `${m ? m.textContent || '' : ''} ${o ? o.textContent || '' : ''}`;
    }).catch(() => '');
    if (/Stamped \d+ page/i.test(combined) || /Stamped \d+ page/i.test(settledOutput)) { gotResult = true; settledOutput = combined; break; }
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { t.note(`error during wait: ${errNow}`); break; }
    const dlCount = await t.page.getByRole('link', { name: /Download/i }).count().catch(() => 0);
    if (dlCount > 0 && /Stamped/i.test(combined)) { gotResult = true; settledOutput = combined; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`polled result: gotResult=${gotResult} output=${(settledOutput || '').slice(0, 400)}`);
  t.assert(gotResult, 'stamp produced result (Stamped meta appeared)');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error after Stamp Date${err ? ': ' + err : ''}`);

  const outText = settledOutput || (await t.outputText().catch(() => ''));
  t.assert(/Stamped 2 page\(s\)/.test(outText), `output reports Stamped 2 page(s) (got: ${String(outText).slice(0, 300)})`);

  const downloadLinkCount = await t.page.getByRole('link', { name: /Download/i }).count().catch(() => 0);
  t.assert(downloadLinkCount > 0, 'Download link present after Stamp Date');

  const clicked = await t.clickDownloadLink(/Download/i);
  t.assert(clicked, 'download link clicked');
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (!dl.length) return;

  t.assert(dl[0].name === 'sample-add-date.pdf', `download named sample-add-date.pdf (got ${dl[0].name})`);
  t.assert(dl[0].bytes > 200, `download non-empty >200 bytes (${dl[0].bytes}b)`);
  t.assert(dl[0].magic === 'pdf', `download magic is pdf (${dl[0].magic})`);

  // Semantic verification of downloaded PDF bytes.
  // pdf-lib Flate-compresses the stamped content streams and hex-encodes the
  // Helvetica-Bold text (`<323032372D30312D3239> Tj` == "2027-01-29"), so
  // decompress every stream and search plain + hex forms.
  const dest = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-add-date', dl[0].name);
  const buf = fs.readFileSync(dest);
  const raw = buf.toString('latin1');
  let decompressed = raw;
  {
    const chunks = [];
    let idx = 0;
    while (true) {
      const s = raw.indexOf('stream\n', idx);
      if (s < 0) break;
      const e = raw.indexOf('\nendstream', s);
      if (e < 0) break;
      const streamBuf = buf.subarray(s + 7, e);
      try { chunks.push(zlib.inflateSync(streamBuf).toString('latin1')); } catch { chunks.push(streamBuf.toString('latin1')); }
      idx = e + 10;
    }
    decompressed = chunks.join('\n');
  }
  const hexDate = Buffer.from(CUSTOM_DATE, 'latin1').toString('hex').toUpperCase();
  const hexDefault = Buffer.from('2026-12-12', 'latin1').toString('hex').toUpperCase();
  t.note(`decompressed streams contains hexDate=${hexDate}: ${decompressed.includes(hexDate)} plain=${decompressed.includes(CUSTOM_DATE)}`);
  t.assert(raw.startsWith('%PDF'), 'downloaded file starts with %PDF');
  t.assert(decompressed.includes(CUSTOM_DATE) || decompressed.includes(hexDate), `downloaded PDF (decompressed) contains custom date ${CUSTOM_DATE} plain-or-hex`);
  const occurrences = decompressed.split(hexDate).length - 1 + (decompressed.includes(hexDate) ? 0 : decompressed.split(CUSTOM_DATE).length - 1);
  // hexEncoded Tj appears once per page; count hex occurrences primarily
  const hexOccurrences = decompressed.split(hexDate).length - 1;
  t.note(`custom date hex occurrences in decompressed PDF: ${hexOccurrences} (plain-split=${decompressed.split(CUSTOM_DATE).length - 1})`);
  t.assert(hexOccurrences >= 2 || occurrences >= 2, `custom date stamped on both pages (occurrences=${Math.max(hexOccurrences, occurrences)} >=2)`);
  t.assert(!decompressed.includes('2026-12-12') && !decompressed.includes(hexDefault), 'downloaded PDF does not contain default date 2026-12-12 (custom value was used)');
  t.assert(decompressed.includes('Scribbleminds sample page one') || raw.includes('Scribbleminds sample page one'), 'original page-one text preserved in downloaded PDF');
  t.assert(decompressed.includes('Scribbleminds sample page two') || raw.includes('Scribbleminds sample page two'), 'original page-two text preserved in downloaded PDF');

  try {
    const { PDFDocument } = await import('pdf-lib');
    const doc = await PDFDocument.load(buf);
    t.assert(doc.getPageCount() === 2, `parsed output page count = 2 (got ${doc.getPageCount()})`);
  } catch (e) {
    t.note(`pdf-lib parse check skipped/failed: ${String(e).slice(0, 200)}`);
    t.assert(false, `pdf-lib semantic parse of download failed: ${String(e).slice(0, 200)}`);
  }

  await t.screenshot();
}
