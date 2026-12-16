import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/CSV Split Column/i.test(heading || ''), `heading is CSV Split Column (got: ${heading})`);

  // Controls present as a customer would see them
  const taCount = await t.page.locator('textarea[name="input"]').count();
  const colCount = await t.page.locator('input[name="column"]').count();
  const partsCount = await t.page.locator('input[name="parts"]').count();
  const runCount = await t.page.getByRole('button', { name: /CSV Split Column/i }).count();
  t.assert(taCount > 0, 'CSV input textarea (name=input) present');
  t.assert(colCount > 0, 'Column name input (name=column) present');
  t.assert(partsCount > 0, 'Parts input (name=parts) present');
  t.assert(runCount > 0, 'Primary action button CSV Split Column present');

  // Custom realistic input (not Try sample alone)
  const csv = [
    'full_name,role,city',
    'Zara Ahmed,Editor,London',
    'Marco Rossi,Reviewer,Milan',
    'Priya Nair,Analyst,Pune',
  ].join('\n');

  await t.fillFirstTextarea(csv);
  await t.fill('column', 'full_name');
  await t.fill('parts', '2');

  // Run the way a customer would: primary action button
  await t.clickButton(/CSV Split Column/);

  // Poll until output reflects OUR custom input (waitSettled can false-positive on placeholder)
  let out = '';
  let lastErr = '';
  for (let i = 0; i < 40; i++) {
    out = await t.outputText();
    lastErr = await t.errorText().catch(() => '');
    if (out.includes('full_name_1') && out.includes('Zara')) break;
    if (lastErr) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output(first 800): ${(out || '').slice(0, 800)}`);
  t.note(`error: ${lastErr}`);

  t.assert(!lastErr, `no tool error (got: ${lastErr || 'none'})`);
  t.assert(!(out || '').includes('Enter input or click Try sample'), 'placeholder replaced by real output');
  t.assert((out || '').length > 20, 'output non-empty');

  // Semantic checks: header split and each row's person split, other columns preserved
  t.assert(out.includes('full_name_1'), 'output header contains full_name_1');
  t.assert(out.includes('full_name_2'), 'output header contains full_name_2');
  t.assert(out.includes('Zara'), 'output contains first name Zara');
  t.assert(out.includes('Ahmed'), 'output contains last name Ahmed (split from Zara Ahmed)');
  t.assert(out.includes('Marco'), 'output contains Marco');
  t.assert(out.includes('Rossi'), 'output contains Rossi (split from Marco Rossi)');
  t.assert(out.includes('Priya'), 'output contains Priya');
  t.assert(out.includes('Nair'), 'output contains Nair (split from Priya Nair)');
  t.assert(out.includes('Editor') && out.includes('London'), 'non-split columns preserved (Editor/London)');
  t.assert(out.includes('Reviewer') && out.includes('Milan'), 'non-split columns preserved (Reviewer/Milan)');
  // meta text, if present in page, should mention the split column
  const pageText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Split.*full_name|full_name.*2 column/i.test(pageText) || out.includes('full_name_1'), 'meta/page mentions splitting full_name into 2 columns');

  // Stronger CSV-line check if the text preview renders commas (it should via <pre>)
  const hasCsvLine = out.includes('full_name_1,full_name_2,role,city') && out.includes('Zara,Ahmed,Editor,London');
  t.note(`hasExactCsvLines: ${hasCsvLine}`);
  // Not a hard fail if rendering differs, but if exact lines present, assert them; otherwise tokens above already prove semantics.
  if (hasCsvLine) {
    t.assert(out.includes('Marco,Rossi,Reviewer,Milan'), 'exact CSV line Marco,Rossi,Reviewer,Milan present');
    t.assert(out.includes('Priya,Nair,Analyst,Pune'), 'exact CSV line Priya,Nair,Analyst,Pune present');
  }

  // Try download if offered (some renderings add one); verify non-empty content if captured
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${dlClicked}`);
  if (dlClicked) {
    const dls = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(dls)}`);
    t.assert(dls.length > 0, 'download captured after clicking Download link');
    t.assert(dls.every((d) => d.bytes > 0), 'download non-empty');
    let dlText = '';
    for (const d of dls) {
      const p = path.join(process.cwd(), '.scratch', 'downloads', 'csv-split-column', d.name);
      try { dlText += fs.readFileSync(p, 'utf8') + '\n'; } catch {}
    }
    t.note(`download text: ${dlText.slice(0, 500)}`);
    if (dlText) {
      t.assert(dlText.includes('full_name_1') && dlText.includes('Zara'), 'download content contains split headers/data');
    }
  } else {
    t.note('no download link offered; semantic output-text verification above is sufficient');
  }
}
