import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Reverse PDF Page Order/i.test(heading), `heading mentions Reverse PDF Page Order: ${heading}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose PDF/.test(bodyText), 'Choose PDF control present');
  t.assert(/Reverse Pages/.test(bodyText), 'Reverse Pages action present in page text');
  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, 'file input present');
  const actionCount = await t.page.getByRole('button', { name: /Reverse Pages/i }).count().catch(() => 0);
  t.assert(actionCount > 0, 'Reverse Pages button found');

  // Primary real use case (custom, not Try sample): upload the 2-page fixture PDF myself.
  // sample.pdf page 1 = "Scribbleminds sample page one", page 2 = "Scribbleminds sample page two".
  await t.uploadFirst(['sample.pdf']);
  await t.page.waitForTimeout(1500);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload contains sample.pdf: ${/sample\.pdf/.test(afterUpload)}`);
  t.assert(/sample\.pdf/.test(afterUpload), 'uploaded sample.pdf is shown after upload');

  // Run the tool the way a customer would.
  await t.clickButton(/Reverse Pages/i);
  // [data-wb-output] holds placeholder text on load, so waitSettled() can
  // return instantly on the placeholder. Poll for the real result instead:
  // a Download link and/or the "Exported N page(s)" meta line.
  let settledOutput = '';
  let gotDownloadLink = false;
  for (let i = 0; i < 90; i++) {
    settledOutput = await t.outputText().catch(() => '');
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { t.note(`error during wait: ${errNow}`); break; }
    const dlCount = await t.page.getByRole('link', { name: /Download/i }).count().catch(() => 0);
    if (dlCount > 0) { gotDownloadLink = true; break; }
    if (/Exported \d+ page/.test(settledOutput)) { gotDownloadLink = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`polled result: downloadLink=${gotDownloadLink} output=${(settledOutput || '').slice(0, 300)}`);
  t.assert(gotDownloadLink, 'reverse produced a result (Download link / Exported meta appeared)');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error after reverse${err ? ': ' + err : ''}`);

  // Meta ("Exported 2 page(s)") is rendered outside [data-wb-output]
  // (that element holds placeholder help text), so scan the full page body.
  const resultBody = await t.page.locator('body').innerText().catch(() => '');
  const exportedMatch = resultBody.match(/Exported[^.\n]*/);
  t.note(`result meta: ${exportedMatch ? exportedMatch[0] : '(none found in body)'}`);
  t.assert(/Exported 2 page/.test(resultBody), 'page reports Exported 2 page(s)');

  const downloadLinkCount = await t.page.getByRole('link', { name: /Download/i }).count().catch(() => 0);
  t.assert(downloadLinkCount > 0, 'Download link present after reverse');

  await t.clickDownloadLink(/Download/i);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (dl.length) {
    t.assert(dl[0].name === 'sample-reverse.pdf', `download named sample-reverse.pdf (got ${dl[0].name})`);
    t.assert(dl[0].bytes > 200, `download non-empty >200 bytes (${dl[0].bytes}b)`);
    t.assert(dl[0].magic === 'pdf', `download magic is pdf (${dl[0].magic})`);

    // Semantic verification: reversed PDF must read page-two BEFORE page-one.
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-reverse', dl[0].name);
    const buf = fs.readFileSync(dest);
    const text = buf.toString('latin1');
    const iOne = text.indexOf('Scribbleminds sample page one');
    const iTwo = text.indexOf('Scribbleminds sample page two');
    t.assert(iOne >= 0, 'reversed PDF contains "Scribbleminds sample page one" text');
    t.assert(iTwo >= 0, 'reversed PDF contains "Scribbleminds sample page two" text');
    t.assert(iTwo >= 0 && iOne >= 0 && iTwo < iOne, 'reversed PDF order is page-two then page-one (pages truly flipped)');
  }
}
