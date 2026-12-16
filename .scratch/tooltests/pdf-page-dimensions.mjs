export default async function run(t) {
  const page = t.page;

  async function pollFor(predicate, timeoutMs = 30000) {
    const start = Date.now();
    let last = {};
    while (Date.now() - start < timeoutMs) {
      const out = await t.outputText().catch(() => '');
      const meta = await page.locator('[data-wb-meta]').textContent().catch(() => '');
      const err = await (t.errorText ? t.errorText() : Promise.resolve('')).catch(() => '');
      const bodyText = await page.evaluate(() => document.body.innerText || '').catch(() => '');
      last = { out: out || '', meta: meta || '', err: err || '', bodyText };
      if (predicate(last)) return last;
      if (err && !predicate(last)) {
        // keep polling briefly in case of transient, but error will surface in asserts
      }
      await page.waitForTimeout(500);
    }
    return last;
  }

  // (1) Page loads with right heading / controls
  await t.goto();
  await page.waitForTimeout(800);
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/PDF Page Dimensions/i.test(h || ''), `heading is PDF Page Dimensions: ${h}`);

  const fileCount = await page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  const runBtnCount = await page.getByRole('button', { name: /PDF Page Dimensions/i }).count();
  t.assert(runBtnCount > 0, `primary action button present (count=${runBtnCount})`);

  const trySampleCount = await page.getByRole('button', { name: /Try sample/i }).count();
  t.assert(trySampleCount > 0, `Try sample button present (count=${trySampleCount})`);

  // (2)+(3) PRIMARY real use: upload OUR chosen fixture sample.pdf (2 pages, 595x842 A4 portrait)
  // This is a custom action, not relying on Try sample alone.
  await t.uploadFirst(['sample.pdf']);
  await page.waitForTimeout(600);

  const fileLabel1 = await page.evaluate(() => {
    const el = document.querySelector('[data-wb-file-label]');
    return el ? (el.textContent || '') : '';
  }).catch(() => '');
  t.note(`file label after sample.pdf upload: ${fileLabel1}`);
  t.assert(/sample\.pdf/i.test(fileLabel1), `file label shows sample.pdf: ${fileLabel1}`);

  await t.clickButton(/PDF Page Dimensions/i);

  // Poll until output reflects OUR custom input (595/842/A4), avoiding placeholder false-positive
  const s1 = await pollFor((s) => s.out.includes('595') && s.out.includes('842'), 30000);
  t.note(`first meta: ${s1.meta} | err: ${s1.err} | output snippet: ${s1.out.slice(0, 500)}`);
  t.assert(!s1.err, `no tool error on sample.pdf run: ${s1.err || '(none)'}`);
  t.assert(s1.out.length > 0 && !/Enter input or click Try sample/i.test(s1.out), 'output is not placeholder after run');
  t.assert(s1.out.includes('595'), 'sample.pdf width pt contains 595');
  t.assert(s1.out.includes('842'), 'sample.pdf height pt contains 842');
  t.assert(/595\.0/.test(s1.out), 'sample.pdf width formatted 595.0 pt');
  t.assert(/842\.0/.test(s1.out), 'sample.pdf height formatted 842.0 pt');
  t.assert(s1.out.includes('209.9'), 'sample.pdf width mm 209.9 (595pt converted)');
  t.assert(s1.out.includes('297'), 'sample.pdf height mm ~297.0 (842pt converted)');
  t.assert(s1.out.includes('A4'), 'sample.pdf paper name A4 detected');
  t.assert(/portrait/i.test(s1.out), 'sample.pdf orientation portrait');
  t.assert(/0\s*°/.test(s1.out) || /0°/.test(s1.out), 'sample.pdf rotation 0° shown');
  t.assert(/Width \(pt\)/i.test(s1.out) && /Height \(pt\)/i.test(s1.out), 'table headers Width/Height (pt) present');
  t.assert(/2\s*page/i.test(s1.meta || s1.out), `meta/output says 2 pages: ${s1.meta}`);

  // Row count semantic check: header + 2 data rows = 3 <tr> in output table
  const rowInfo1 = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-wb-output] table tr')];
    return { count: rows.length, texts: rows.map(r => (r.textContent || '').trim()) };
  }).catch(() => ({ count: 0, texts: [] }));
  t.note(`first table rows (${rowInfo1.count}): ${JSON.stringify(rowInfo1.texts)}`);
  t.assert(rowInfo1.count === 3, `sample.pdf table has header+2 page rows (count=${rowInfo1.count})`);
  if (rowInfo1.texts.length >= 3) {
    t.assert(rowInfo1.texts[1].startsWith('1') && rowInfo1.texts[1].includes('595.0'), `row1 is page 1 with 595: ${rowInfo1.texts[1]}`);
    t.assert(rowInfo1.texts[2].startsWith('2') && rowInfo1.texts[2].includes('842.0'), `row2 is page 2 with 842: ${rowInfo1.texts[2]}`);
  }

  const dl1 = await t.saveDownloads().catch(() => []);
  t.note(`downloads after first run (none expected for table tool): ${JSON.stringify(dl1)}`);
  // Table-only tool: no download required; semantic text above is the verification.

  // Second custom file to prove output tracks input (not placeholder/sample cache):
  // reload and upload sample2.pdf (1 page, same A4 size) -> meta must say 1 page, table header+1 row
  await t.goto();
  await page.waitForTimeout(800);
  const h2 = await t.heading();
  t.assert(/PDF Page Dimensions/i.test(h2 || ''), `heading after reload: ${h2}`);
  await t.uploadFirst(['sample2.pdf']);
  await page.waitForTimeout(600);
  const fileLabel2 = await page.evaluate(() => {
    const el = document.querySelector('[data-wb-file-label]');
    return el ? (el.textContent || '') : '';
  }).catch(() => '');
  t.note(`file label after sample2.pdf upload: ${fileLabel2}`);
  t.assert(/sample2\.pdf/i.test(fileLabel2), `file label shows sample2.pdf: ${fileLabel2}`);

  await t.clickButton(/PDF Page Dimensions/i);
  const s2 = await pollFor((s) => s.out.includes('595') && s.out.includes('842') && /1\s*page/i.test(s.meta || s.out), 30000);
  t.note(`second meta: ${s2.meta} | err: ${s2.err} | output snippet: ${s2.out.slice(0, 500)}`);
  t.assert(!s2.err, `no tool error on sample2.pdf run: ${s2.err || '(none)'}`);
  t.assert(/1\s*page/i.test(s2.meta || s2.out), `meta/output says 1 page for sample2.pdf: ${s2.meta}`);
  t.assert(s2.out.includes('595') && s2.out.includes('842'), 'sample2.pdf dimensions 595x842 present');
  t.assert(s2.out.includes('A4') && /portrait/i.test(s2.out), 'sample2.pdf A4 portrait');

  const rowInfo2 = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-wb-output] table tr')];
    return { count: rows.length, texts: rows.map(r => (r.textContent || '').trim()) };
  }).catch(() => ({ count: 0, texts: [] }));
  t.note(`second table rows (${rowInfo2.count}): ${JSON.stringify(rowInfo2.texts)}`);
  t.assert(rowInfo2.count === 2, `sample2.pdf table has header+1 page row (count=${rowInfo2.count})`);
  if (rowInfo2.texts.length >= 2) {
    t.assert(rowInfo2.texts[1].startsWith('1'), `sample2 row is page 1: ${rowInfo2.texts[1]}`);
  }
}
