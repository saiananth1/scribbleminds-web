export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.assert(/PDF Compare/i.test(h), `heading is PDF Compare: "${h.trim()}"`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `at least one file input present (count=${fileCount})`);
  const isMultiple = fileCount
    ? await t.page.locator('input[type="file"]').first().evaluate((el) => el.multiple).catch(() => false)
    : false;
  t.assert(isMultiple, 'file input accepts multiple PDFs for comparison');

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Compare PDFs/i.test(body0), 'page describes comparing PDFs');

  // PRIMARY custom use case (not Try sample): upload two of my own fixture PDFs
  // sample.pdf  = 2 pages: "Scribbleminds sample page one" (4 words), "Scribbleminds sample page two" (4 words)
  // sample2.pdf = 1 page : "Second document page" (3 words)
  // Expected: meta "sample.pdf (2p) vs sample2.pdf (1p) — 2 page(s) differ by text."
  // Page 1: A=4 B=3 similarity 17% (common word "page": 1/6) status "different text"
  // Page 2: A=4 B=0 similarity 0% status "only in A"
  await t.uploadFirst(['sample.pdf', 'sample2.pdf']);
  await t.page.waitForTimeout(800);

  const bodyAfterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload contains sample.pdf=${bodyAfterUpload.includes('sample.pdf')} sample2.pdf=${bodyAfterUpload.includes('sample2.pdf')}`);

  await t.clickButton(/PDF Compare/i);

  // Poll until output reflects OUR custom filenames (waitSettled can false-positive on placeholder / stale output)
  let combined = '';
  let output = '';
  let meta = '';
  let lastErr = '';
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    output = await t.outputText().catch(() => '');
    meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
    combined = `${meta || ''}\n${output || ''}`;
    if ((await t.errorText().catch(() => ''))) {
      lastErr = await t.errorText();
      break;
    }
    if (combined.includes('sample.pdf') && combined.includes('different text')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`meta: ${(meta || '').trim()}`);
  t.note(`output: ${(output || '').trim().slice(0, 600)}`);
  if (lastErr) t.note(`error: ${lastErr}`);

  t.assert(!lastErr, `no tool error${lastErr ? `: ${lastErr}` : ''}`);
  t.assert(combined.includes('sample.pdf') && combined.includes('sample2.pdf'), 'result names both uploaded PDFs (sample.pdf vs sample2.pdf)');
  t.assert(/sample\.pdf\s*\(2p\)/.test(combined) && /sample2\.pdf\s*\(1p\)/.test(combined), 'meta reports correct page counts 2p vs 1p');
  t.assert(/2 page\(s\) differ/.test(combined), 'meta reports 2 pages differ by text');
  t.assert(combined.includes('different text'), 'page 1 flagged "different text"');
  t.assert(combined.includes('only in A'), 'page 2 flagged "only in A" (present only in sample.pdf)');
  t.assert(combined.includes('17%'), 'page 1 similarity 17% (shared word "page" out of 6 distinct)');
  t.assert(combined.includes('Similarity') && combined.includes('A words') && combined.includes('B words'), 'table headers show Page/A words/B words/Similarity/Status');

  // Row-level word-count checks on the rendered table (avoid false positives from unrelated page text)
  const rowsText = await t.page.locator('[data-wb-output] table').allInnerTexts().catch(() => []);
  const tableText = rowsText.join('\n');
  t.note(`table: ${tableText.slice(0, 600)}`);
  t.assert(/1\s+4\s+3\s+17%/.test(tableText), 'table page 1 row is 4 A-words, 3 B-words, 17%');
  t.assert(/2\s+4\s+0\s+0%/.test(tableText), 'table page 2 row is 4 A-words, 0 B-words, 0%');

  // This tool returns a rows table (no file download expected); try download link anyway, non-fatal if absent
  const hadDownload = await t.clickDownloadLink().catch(() => false);
  if (hadDownload) {
    const dl = await t.saveDownloads();
    t.assert(dl.length > 0 && dl.every((d) => d.bytes > 0), `download(s) non-empty: ${JSON.stringify(dl)}`);
  } else {
    t.note('no download link (rows-only output) — verified via rendered table');
  }
}
