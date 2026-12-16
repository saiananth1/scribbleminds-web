import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading=${heading}`);
  t.assert(/pdf studio/i.test(heading), `heading is PDF Studio (got "${heading.trim()}")`);

  // Controls present
  const hasFile = await t.page.locator('input[type="file"][data-wb-file]').count();
  const hasMode = await t.page.locator('select[name="mode"][data-wb-field]').count();
  const hasPages = await t.page.locator('input[name="pages"][data-wb-field]').count();
  const hasDegrees = await t.page.locator('input[name="degrees"][data-wb-field]').count();
  const hasRun = await t.page.locator('button[data-wb-run]').count();
  const hasSample = await t.page.locator('button[data-wb-sample]').count();
  t.assert(hasFile > 0, 'file input present');
  t.assert(hasMode > 0, 'mode select present');
  t.assert(hasPages > 0, 'pages input present');
  t.assert(hasDegrees > 0, 'degrees input present');
  t.assert(hasRun > 0, 'primary run button present');
  t.assert(hasSample > 0, 'Try sample button present');
  const runText = hasRun ? (await t.page.locator('button[data-wb-run]').first().textContent() || '').trim() : '';
  t.note(`run button text=${runText}`);
  t.assert(/pdf studio/i.test(runText), `primary button labelled PDF Studio (got "${runText}")`);

  // CUSTOM realistic input: upload 2-page fixture, extract ONLY page 2
  // (default is rotate/90deg which would keep 2 pages, so 1-page output with
  //  "extract" in meta proves our custom values were applied)
  await t.upload('input[type="file"][data-wb-file]', ['sample.pdf']);
  await t.fill('mode', 'extract');
  await t.fill('pages', '2');
  await t.fill('degrees', '90');

  const modeVal = await t.page.locator('select[name="mode"]').inputValue().catch(() => '');
  const pagesVal = await t.page.locator('input[name="pages"]').inputValue().catch(() => '');
  const fileLabel = await t.page.locator('[data-wb-file-label]').textContent().catch(() => '');
  t.note(`after fill: mode=${modeVal} pages=${pagesVal} fileLabel=${fileLabel}`);
  t.assert(modeVal === 'extract', `mode set to extract (got ${modeVal})`);
  t.assert(pagesVal === '2', `pages set to 2 (got ${pagesVal})`);
  t.assert(/sample\.pdf/i.test(fileLabel || ''), `file label shows sample.pdf (got "${fileLabel}")`);

  // Run the way a customer would
  await t.clickButton(/pdf studio/i);

  // Poll until output reflects OUR custom input (placeholder text pre-exists, so waitSettled false-positives)
  let meta = '';
  let err = '';
  let outText = '';
  let downloadHref = '';
  const start = Date.now();
  while (Date.now() - start < 45000) {
    meta = (await t.page.locator('[data-wb-meta]').textContent().catch(() => '')) || '';
    err = await t.errorText();
    if (err) break;
    outText = await t.outputText();
    downloadHref = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('[data-wb-actions] a')].find((x) => /download/i.test(x.textContent || ''));
      return a ? (a.getAttribute('href') || '') + '|' + (a.textContent || '') : '';
    }).catch(() => '');
    if (/extract/i.test(meta) && /1 page/i.test(meta) && downloadHref) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`meta=${meta} err=${err} download=${downloadHref} out=${(outText||'').slice(0,200)}`);
  t.assert(!err, `no tool error${err ? ': ' + err : ''}`);
  t.assert(/extract/i.test(meta), `meta mentions extract mode (got "${meta.trim()}")`);
  t.assert(/produced 1 page/i.test(meta), `meta says produced 1 page (got "${meta.trim()}")`);
  t.assert(!!downloadHref, 'download link appeared in output actions');

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'clicked download link');
  await t.page.waitForTimeout(800);
  const saved = await t.saveDownloads();
  t.note(`saved=${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, 'download captured via saveDownloads');
  if (saved.length) {
    t.assert(saved[0].bytes > 100, `download non-empty (${saved[0].bytes} bytes)`);
    t.assert(saved[0].magic === 'pdf', `download magic is pdf (got ${saved[0].magic})`);
    t.assert(/-studio\.pdf$/i.test(saved[0].name), `download named *-studio.pdf (got ${saved[0].name})`);

    // Semantic check on the actual PDF bytes: page 2 text kept, page 1 text dropped
    try {
      const dest = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-studio', saved[0].name);
      const buf = fs.readFileSync(dest);
      const raw = buf.toString('latin1');
      t.note(`rawHasPageTwo=${/page two/i.test(raw)} rawHasPageOne=${/page one/i.test(raw)} head=${raw.slice(0,20)}`);
      t.assert(buf.subarray(0,4).toString() === '%PDF', 'download starts with %PDF');
      t.assert(/page two/i.test(raw), 'downloaded PDF contains page-two text');
      t.assert(!/page one/i.test(raw), 'downloaded PDF does NOT contain page-one text (extract worked)');
    } catch (e) {
      t.note(`raw check failed to read: ${e}`);
    }
  }
}
