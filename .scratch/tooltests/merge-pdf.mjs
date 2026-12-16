import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Merge PDFs/i.test(heading), `heading mentions Merge PDFs: ${heading}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose PDFs/.test(bodyText), 'Choose PDFs control present');
  t.assert(/PDF files only|drop PDFs here/i.test(bodyText), 'PDF-only / drop hint present');
  const chooseCount = await t.page.getByRole('button', { name: 'Choose PDFs' }).count();
  t.assert(chooseCount > 0, 'Choose PDFs button found');
  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, 'file input present');

  // Primary real use case: upload TWO fixture PDFs (2-page + 1-page)
  await t.uploadFirst(['sample.pdf', 'sample2.pdf']);
  await t.page.waitForTimeout(2000);

  const list = t.page.getByRole('list', { name: 'File order' });
  const listText = await list.innerText().catch(() => '');
  t.note(`file order before reorder: ${listText.replace(/\s+/g, ' ')}`);
  t.assert(/sample\.pdf.*2 pages/.test(listText), 'file order lists sample.pdf with 2 pages');
  t.assert(/sample2\.pdf.*1 page/.test(listText), 'file order lists sample2.pdf with 1 page');

  const statusText = await t.page.locator('[data-status]').first().innerText().catch(() => '');
  t.note(`status: ${statusText}`);
  t.assert(/2 files/.test(statusText) && /3 of 100 pages/.test(statusText), 'status shows 2 files · 3 of 100 pages');
  t.assert(/of 50 MB/.test(statusText), 'status shows of 50 MB limit');

  // Custom realistic action: reorder so Second document comes FIRST
  const moveBtn = t.page.getByRole('button', { name: /Move sample2\.pdf up/i });
  const moveCount = await moveBtn.count().catch(() => 0);
  t.assert(moveCount > 0, 'Move sample2.pdf up button present');
  if (moveCount > 0) {
    await moveBtn.first().click();
    await t.page.waitForTimeout(800);
    const listText2 = await list.innerText().catch(() => '');
    t.note(`file order after reorder: ${listText2.replace(/\s+/g, ' ')}`);
    const idxSecond = listText2.indexOf('sample2.pdf');
    const idxSample = listText2.indexOf('sample.pdf');
    t.assert(idxSecond >= 0 && idxSample >= 0 && idxSecond < idxSample, 'after Move up, sample2.pdf is first in order');
  }

  // Run tool the way a customer would
  await t.clickButton(/Merge PDFs/i);
  const settled = await t.waitSettled(45000);
  t.note(`settled=${settled.kind} output=${(settled.output || '').slice(0, 200)}`);
  t.assert(settled.kind === 'output', 'merge produced a result (settled=output)');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error after merge${err ? ': ' + err : ''}`);

  const downloadLinkCount = await t.page.getByRole('link', { name: /Download PDF/i }).count().catch(() => 0);
  t.assert(downloadLinkCount > 0, 'Download PDF link present after merge');

  await t.clickDownloadLink(/Download PDF/i);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (dl.length) {
    t.assert(dl[0].name === 'merged.pdf', `download named merged.pdf (got ${dl[0].name})`);
    t.assert(dl[0].bytes > 500, `download non-empty >500 bytes (${dl[0].bytes}b)`);
    t.assert(dl[0].magic === 'pdf', `download magic is pdf (${dl[0].magic})`);

    // Semantic verification: merged PDF content in reordered sequence
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'merge-pdf', dl[0].name);
    const buf = fs.readFileSync(dest);
    const text = buf.toString('latin1');
    const iSecond = text.indexOf('Second document page');
    const iOne = text.indexOf('Scribbleminds sample page one');
    const iTwo = text.indexOf('Scribbleminds sample page two');
    t.assert(iSecond >= 0, 'merged PDF contains "Second document page" text');
    t.assert(iOne >= 0, 'merged PDF contains "Scribbleminds sample page one" text');
    t.assert(iTwo >= 0, 'merged PDF contains "Scribbleminds sample page two" text');
    t.assert(iSecond >= 0 && iOne > iSecond && iTwo > iOne, 'merged PDF page order is Second, page-one, page-two (reorder honoured)');
  }
}
