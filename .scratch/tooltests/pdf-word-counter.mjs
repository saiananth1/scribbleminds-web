export default async function run(t) {
  const { page } = t;

  await t.goto();
  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/PDF Word/i.test(heading) && /Counter/i.test(heading), `heading is PDF Word & Character Counter: "${heading}"`);

  const bodyText = await page.locator('body').innerText().catch(() => '');
  t.assert(/Choose PDF/.test(bodyText), 'Choose PDF control present');
  t.assert(/Count PDF Words/.test(bodyText), 'Count PDF Words action present in page text');

  const runBtnCount = await page.getByRole('button', { name: /Count PDF Words/i }).count().catch(() => 0);
  t.assert(runBtnCount > 0, `Count PDF Words button present (count=${runBtnCount})`);
  const fileCount = await page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  // --- PRIMARY use case 1: customer uploads their own 2-page PDF ---
  // Fixture sample.pdf pages: "Scribbleminds sample page one" / "...page two"
  // => 4 words + 4 words = 8 total; 29 chars per page; 58 chars total.
  await t.uploadFirst(['sample.pdf']);
  await page.waitForTimeout(600);
  const label1 = await page.evaluate(() => {
    const el = document.querySelector('[data-wb-file-label]');
    return el ? (el.textContent || '').trim() : '';
  }).catch(() => '');
  t.note(`file label after upload1: "${label1}"`);
  t.assert(/sample\.pdf/.test(label1), `file label shows sample.pdf: "${label1}"`);

  // Run the way a customer would: click the primary action (liveRun=false, upload alone does not run)
  await t.clickButton(/Count PDF Words/i);
  await page.waitForFunction(() => {
    const meta = document.querySelector('[data-wb-meta]');
    const out = document.querySelector('[data-wb-output]');
    return meta && /8 words/.test(meta.textContent || '') && out && /Total/.test(out.textContent || '');
  }, null, { timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(400);

  const meta1 = await page.evaluate(() => {
    const el = document.querySelector('[data-wb-meta]');
    return el ? (el.textContent || '').trim() : '';
  }).catch(() => '');
  const rows1 = await page.evaluate(() => {
    const trs = [...document.querySelectorAll('[data-wb-output] table tr')];
    return trs.map((tr) => [...tr.querySelectorAll('th,td')].map((c) => (c.textContent || '').trim()));
  }).catch(() => []);
  const outText1 = await t.outputText();
  const err1 = await t.errorText();
  const status1 = await page.evaluate(() => {
    const el = document.querySelector('[data-wb-status]');
    return el ? (el.textContent || '').trim() : '';
  }).catch(() => '');
  t.note(`run1 meta="${meta1}" rows=${JSON.stringify(rows1)} status="${status1}" error="${err1}" output="${(outText1 || '').replace(/\s+/g, ' ').slice(0, 200)}"`);

  t.assert(!err1, `no error after run1${err1 ? ': ' + err1 : ''}`);
  t.assert(/2 page\(s\)/.test(meta1) && /8 words/.test(meta1), `meta shows 2 page(s) · 8 words: "${meta1}"`);
  t.assert(/Done/i.test(status1), `status Done after run1: "${status1}"`);
  t.assert(rows1.length === 4, `table has header + 2 pages + total rows (got ${rows1.length}): ${JSON.stringify(rows1)}`);
  if (rows1.length >= 4) {
    t.assert(rows1[0].join('|') === 'Page|Words|Characters', `header row Page|Words|Characters: ${rows1[0].join('|')}`);
    t.assert(rows1[1].join('|') === '1|4|29', `page1 row 1|4|29: ${rows1[1].join('|')}`);
    t.assert(rows1[2].join('|') === '2|4|29', `page2 row 2|4|29: ${rows1[2].join('|')}`);
    t.assert(rows1[3].join('|') === 'Total|8|58', `total row Total|8|58: ${rows1[3].join('|')}`);
  }
  t.assert(/Total/.test(outText1 || '') && /8/.test(outText1 || ''), 'output text contains Total / 8');

  // --- PRIMARY use case 2 (custom, independent file): 1-page PDF ---
  // Fixture sample2.pdf: "Second document page" => 3 words, 20 chars.
  // Proves counts are computed from the uploaded file, not the built-in sample.
  await t.uploadFirst(['sample2.pdf']);
  await page.waitForTimeout(600);
  const label2 = await page.evaluate(() => {
    const el = document.querySelector('[data-wb-file-label]');
    return el ? (el.textContent || '').trim() : '';
  }).catch(() => '');
  t.note(`file label after upload2: "${label2}"`);
  t.assert(/sample2\.pdf/.test(label2), `file label shows sample2.pdf: "${label2}"`);

  await t.clickButton(/Count PDF Words/i);
  await page.waitForFunction(() => {
    const meta = document.querySelector('[data-wb-meta]');
    const out = document.querySelector('[data-wb-output]');
    return meta && /1 page\(s\)/.test(meta.textContent || '') && /3 words/.test(meta.textContent || '') && out && /Total/.test(out.textContent || '');
  }, null, { timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(400);

  const meta2 = await page.evaluate(() => {
    const el = document.querySelector('[data-wb-meta]');
    return el ? (el.textContent || '').trim() : '';
  }).catch(() => '');
  const rows2 = await page.evaluate(() => {
    const trs = [...document.querySelectorAll('[data-wb-output] table tr')];
    return trs.map((tr) => [...tr.querySelectorAll('th,td')].map((c) => (c.textContent || '').trim()));
  }).catch(() => []);
  const err2 = await t.errorText();
  t.note(`run2 meta="${meta2}" rows=${JSON.stringify(rows2)} error="${err2}"`);

  t.assert(!err2, `no error after run2${err2 ? ': ' + err2 : ''}`);
  t.assert(/1 page\(s\)/.test(meta2) && /3 words/.test(meta2), `meta2 shows 1 page(s) · 3 words: "${meta2}"`);
  t.assert(rows2.length === 3, `table2 has header + 1 page + total rows (got ${rows2.length}): ${JSON.stringify(rows2)}`);
  if (rows2.length >= 3) {
    t.assert(rows2[1].join('|') === '1|3|20', `page row 1|3|20: ${rows2[1].join('|')}`);
    t.assert(rows2[2].join('|') === 'Total|3|20', `total row Total|3|20: ${rows2[2].join('|')}`);
  }
  // Tool returns rows/meta only (no downloads by design) — semantic output check above is the verification.
  const dl = await t.saveDownloads();
  t.note(`downloads (expected none): ${JSON.stringify(dl)}`);
}
