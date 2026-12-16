import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Number PDF Pages/i.test(heading), `heading is Number PDF Pages: ${heading}`);

  // Poll for hydration: page may need >800ms before controls render in body text
  let bodyText = '';
  for (let i = 0; i < 30; i++) {
    bodyText = await t.page.locator('body').innerText().catch(() => '');
    if (/Choose PDF|Where should numbers appear|Add page numbers/.test(bodyText)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`initial body snippet: ${bodyText.replace(/\s+/g, ' ').slice(0, 500)}`);
  t.assert(/Choose PDF|PDF document|Upload again/.test(bodyText) || (await t.page.locator('input[type="file"]').count()) > 0, 'Choose PDF / file control present (polled)');
  t.assert(/First page number/.test(bodyText), 'First page number control present');
  t.assert(/Add page numbers/.test(bodyText), 'Add page numbers action present in page text');
  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, `file input present (count=${fileInputCount})`);

  // PRIMARY real use case (custom, not Try sample alone):
  // Upload 2-page fixture, start numbering at 957 (appendix continuation),
  // position top-right (default bottom-center), margin generous (default standard).
  const START = '957';
  const SECOND = '958'; // 957 + page2 index 1
  await t.uploadFirst(['sample.pdf']);
  // poll until uploaded file is reflected (harness wait is only 400ms)
  let afterUpload = '';
  for (let i = 0; i < 40; i++) {
    afterUpload = await t.page.locator('body').innerText().catch(() => '');
    if (/sample\.pdf/.test(afterUpload)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`afterUpload snippet: ${afterUpload.replace(/\s+/g, ' ').slice(0, 400)}`);
  t.assert(/sample\.pdf/.test(afterUpload), 'uploaded sample.pdf is shown after upload');
  t.assert(/Where should numbers appear/.test(afterUpload), 'position label present after upload');
  t.assert(/Margin/.test(afterUpload), 'Margin control present after upload');
  t.assert(/Top right/.test(afterUpload) && /Bottom center/.test(afterUpload), 'position choices Top right / Bottom center present after upload');
  const btnCountAfter = await t.page.getByRole('button', { name: /Add page numbers/i }).count().catch(() => 0);
  t.note(`Add page numbers button count after upload: ${btnCountAfter}`);
  t.assert(btnCountAfter > 0, `Add page numbers button found after upload (count=${btnCountAfter})`);

  // Custom start number
  let startOk = false;
  try {
    await t.fill('start', START);
    const v = await t.page.locator('input[name="start"], textarea[name="start"]').first().inputValue().catch(() => '');
    t.note(`start field value after fill: ${v}`);
    startOk = v === START;
  } catch (e) {
    t.note(`fill start via harness failed: ${String(e).slice(0, 300)}`);
    // fallback: first number input
    try {
      await t.page.locator('input[type="number"]').first().fill(START);
      const v = await t.page.locator('input[type="number"]').first().inputValue().catch(() => '');
      startOk = v === START;
      t.note(`start fallback value: ${v}`);
    } catch (e2) { t.note(`start fallback failed: ${String(e2).slice(0, 300)}`); }
  }
  t.assert(startOk, `First page number holds custom ${START}`);

  // Custom position: top-right radio
  let posOk = false;
  try {
    const radio = t.page.locator('input[name="position"][value="top-right"]');
    const c = await radio.count().catch(() => 0);
    t.note(`top-right radio count: ${c}`);
    if (c > 0) {
      await radio.first().check({ force: true }).catch(async () => { await radio.first().click({ force: true }); });
      await t.page.waitForTimeout(400);
      posOk = await radio.first().isChecked().catch(() => false);
      if (!posOk) {
        const checkedVal = await t.page.evaluate(() => {
          const el = document.querySelector('input[name="position"]:checked');
          return el ? el.value : '';
        }).catch(() => '');
        t.note(`checked position value: ${checkedVal}`);
        posOk = checkedVal === 'top-right';
      }
    }
  } catch (e) { t.note(`position radio failed: ${String(e).slice(0, 300)}`); }
  if (!posOk) {
    try {
      const lbl = t.page.getByText('Top right', { exact: true }).first();
      if (await lbl.count()) {
        await lbl.click();
        await t.page.waitForTimeout(400);
        const checkedVal = await t.page.evaluate(() => {
          const el = document.querySelector('input[name="position"]:checked');
          return el ? el.value : '';
        }).catch(() => '');
        t.note(`checked position after label click: ${checkedVal}`);
        posOk = checkedVal === 'top-right';
      }
    } catch (e) { t.note(`position label click failed: ${String(e).slice(0, 300)}`); }
  }
  t.assert(posOk, 'position top-right is selected (non-default)');

  // Custom margin: generous select
  let marginOk = false;
  try {
    await t.fill('margin', 'generous');
    const v = await t.page.locator('select[name="margin"], input[name="margin"]').first().inputValue().catch(() => '');
    t.note(`margin value after fill: ${v}`);
    marginOk = v === 'generous';
  } catch (e) { t.note(`fill margin failed: ${String(e).slice(0, 300)}`); }
  if (!marginOk) {
    try {
      const sel = t.page.locator('select[name="margin"]').first();
      if (await sel.count()) { await sel.selectOption('generous'); marginOk = (await sel.inputValue().catch(() => '')) === 'generous'; }
    } catch (e) { t.note(`margin select fallback failed: ${String(e).slice(0, 300)}`); }
  }
  t.assert(marginOk, 'margin generous is selected (non-default)');

  // Run the tool the way a customer would
  await t.clickButton(/Add page numbers/i);

  // Poll until output reflects OUR custom input (957-958), not placeholder/default.
  // This studio renders result note in body/status (not [data-wb-output]), so search body+meta+output.
  let combined = '';
  let gotResult = false;
  for (let i = 0; i < 90; i++) {
    combined = await t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      const m = document.querySelector('[data-wb-meta]');
      return `${m ? m.textContent || '' : ''} ${o ? o.textContent || '' : ''} ${document.body ? document.body.innerText || '' : ''}`;
    }).catch(() => '');
    if (/Numbered 2 pages/.test(combined) && combined.includes('957') && combined.includes('958')) { gotResult = true; break; }
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { t.note(`error during wait: ${errNow}`); break; }
    await t.page.waitForTimeout(500);
  }
  // Fallback evidence: if body note not captured before download, download-link + semantic PDF check below is authoritative;
  // record snippet for diagnostics
  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  t.note(`bodyAfter snippet: ${bodyAfter.replace(/\s+/g, ' ').slice(0, 800)}`);
  t.note(`polled result: gotResult=${gotResult} combinedSnippet=${(combined || '').replace(/\s+/g, ' ').slice(0, 400)}`);
  t.assert(gotResult || /Numbered 2 pages/.test(bodyAfter), 'numbering produced result reporting Numbered 2 pages, 957-958 (body/status polled)');
  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error after Add page numbers${err ? ': ' + err : ''}`);
  t.assert(/Numbered 2 page/.test(combined) || /Numbered 2 page/.test(bodyAfter), `output/body reports Numbered 2 pages (got snippet: ${String(bodyAfter).replace(/\s+/g, ' ').slice(0, 300)})`);

  const downloadLinkCount = await t.page.getByRole('link', { name: /Download/i }).count().catch(() => 0);
  t.assert(downloadLinkCount > 0, 'Download link present after numbering');

  const clicked = await t.clickDownloadLink(/Download/i);
  t.assert(clicked, 'download link clicked');
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (!dl.length) return;

  t.assert(dl[0].name === 'sample-numbered.pdf', `download named sample-numbered.pdf (got ${dl[0].name})`);
  t.assert(dl[0].bytes > 200, `download non-empty >200 bytes (${dl[0].bytes}b)`);
  t.assert(dl[0].magic === 'pdf', `download magic is pdf (${dl[0].magic})`);

  // Semantic verification: decompress streams, pdf-lib hex-encodes Helvetica-Bold text
  // "957" -> 393537, "958" -> 393538
  const dest = path.join(process.cwd(), '.scratch', 'downloads', 'number-pdf-pages', dl[0].name);
  const buf = fs.readFileSync(dest);
  const raw = buf.toString('latin1');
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
  const decompressed = chunks.join('\n');
  const hexStart = Buffer.from(START, 'latin1').toString('hex').toUpperCase(); // 393537
  const hexSecond = Buffer.from(SECOND, 'latin1').toString('hex').toUpperCase(); // 393538
  const hexOne = Buffer.from('1', 'latin1').toString('hex').toUpperCase();
  t.note(`hexStart=${hexStart} hexSecond=${hexSecond} inDecompressed plain957=${decompressed.includes(START)} plain958=${decompressed.includes(SECOND)}`);
  const iStart = decompressed.indexOf(hexStart);
  const iSecond = decompressed.indexOf(hexSecond);
  const iStartPlain = decompressed.indexOf(START);
  const iSecondPlain = decompressed.indexOf(SECOND);
  t.assert(raw.startsWith('%PDF'), 'downloaded file starts with %PDF');
  t.assert(iStart >= 0 || iStartPlain >= 0, `downloaded PDF contains first page number ${START} (plain-or-hex)`);
  t.assert(iSecond >= 0 || iSecondPlain >= 0, `downloaded PDF contains second page number ${SECOND} (plain-or-hex)`);
  const firstIdx = iStart >= 0 ? iStart : iStartPlain;
  const secondIdx = iSecond >= 0 ? iSecond : iSecondPlain;
  // prefer hex indices for ordering if both hex present
  if (iStart >= 0 && iSecond >= 0) {
    t.assert(iStart < iSecond, 'page numbers appear in order 957 before 958 in PDF streams');
  } else {
    t.assert(firstIdx >= 0 && secondIdx > firstIdx, 'page numbers appear in order 957 before 958');
  }
  // Each number should appear at least once; note occurrences (hex)
  const occStart = decompressed.split(hexStart).length - 1;
  const occSecond = decompressed.split(hexSecond).length - 1;
  t.note(`hex occurrences: 957=${occStart} 958=${occSecond}`);
  t.assert(occStart >= 1 || decompressed.split(START).length - 1 >= 1, '957 stamped (occurrence >=1)');
  t.assert(occSecond >= 1 || decompressed.split(SECOND).length - 1 >= 1, '958 stamped (occurrence >=1)');
  t.assert(decompressed.includes('Scribbleminds sample page one') || raw.includes('Scribbleminds sample page one'), 'original page-one text preserved');
  t.assert(decompressed.includes('Scribbleminds sample page two') || raw.includes('Scribbleminds sample page two'), 'original page-two text preserved');

  try {
    const { PDFDocument } = await import('pdf-lib');
    const doc = await PDFDocument.load(buf);
    t.assert(doc.getPageCount() === 2, `parsed output page count = 2 (got ${doc.getPageCount()})`);
  } catch (e) {
    t.note(`pdf-lib parse check failed: ${String(e).slice(0, 300)}`);
    t.assert(false, `pdf-lib semantic parse of download failed: ${String(e).slice(0, 200)}`);
  }

  await t.screenshot();
}
