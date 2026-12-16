export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /JSON to SQL/i.test(h), `heading is JSON to SQL INSERT: ${h}`);

  // Controls present
  const hasTextarea = await t.page.locator('textarea[name="input"]').count();
  t.assert(hasTextarea > 0, 'JSON array textarea (name=input) present');
  const hasTable = await t.page.locator('input[name="tableName"]').count();
  t.assert(hasTable > 0, 'Target table name input (name=tableName) present');
  const genBtn = await t.page.getByRole('button', { name: /Generate SQL/i }).count();
  t.assert(genBtn > 0, 'Generate SQL primary button present');
  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/JSON array of objects/i.test(bodyText), 'label JSON array of objects visible');
  t.assert(/Target table name/i.test(bodyText), 'label Target table name visible');

  // PRIMARY real use case: own realistic customers JSON (apostrophe, booleans, decimals)
  const json = JSON.stringify([
    { id: 101, name: "Maya O'Connor", city: 'Seattle', score: 97.5, active: true },
    { id: 102, name: 'Jonas Becker', city: 'Hamburg', score: 88, active: false },
    { id: 103, name: 'Priya Nair', city: 'Bengaluru', score: 91, active: true },
  ], null, 2);

  await t.fill('input', json);
  await t.fill('tableName', 'customers');
  await t.page.waitForTimeout(300);

  // verify values actually in fields before running
  const inputVal = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(inputVal.includes("Maya O'Connor"), 'filled JSON is in textarea before run');
  const tableVal = await t.page.locator('input[name="tableName"]').first().inputValue().catch(() => '');
  t.assert(tableVal === 'customers', `tableName filled as customers (got ${tableVal})`);

  // Vite dev overlay can intercept pointer events headless; dismiss it (dev artifact, not app UI)
  await t.page.evaluate(() => { document.querySelectorAll('vite-error-overlay').forEach((e) => e.remove()); }).catch(() => {});
  await t.page.waitForTimeout(300);
  try {
    await t.clickButton(/Generate SQL/i);
  } catch (e) {
    t.note(`normal click failed (${String(e).slice(0, 200)}), retrying force click`);
    await t.page.evaluate(() => { document.querySelectorAll('vite-error-overlay').forEach((el) => el.remove()); }).catch(() => {});
    await t.page.getByRole('button', { name: /Generate SQL/i }).first().click({ force: true });
  }
  const settled = await t.waitSettled(30000);
  t.note(`settled: ${settled.kind} ${settled.error || ''}`);
  t.assert(settled.kind === 'output', `produced output (kind=${settled.kind} err=${settled.error || ''})`);

  const getOutput = async () => t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    if (!out) return '';
    const fields = [...out.querySelectorAll('textarea, input')].map((e) => e.value || '').join('\n');
    return ((out.textContent || '') + '\n' + fields).trim();
  }).catch(() => '');

  let output = await getOutput();
  if (!output || output.length < 20) {
    // brief polling for rendered <pre>
    for (let i = 0; i < 10 && (!output || !output.includes('INSERT')); i++) {
      await t.page.waitForTimeout(500);
      output = await getOutput();
    }
  }
  // fallback to harness outputText / body
  if (!output.includes('INSERT')) {
    const hOut = await t.outputText().catch(() => '');
    if (hOut && hOut.length > output.length) output = hOut;
  }
  t.note(`output preview: ${output.slice(0, 500)}`);

  t.assert(output.includes('INSERT INTO customers'), 'output contains INSERT INTO customers');
  t.assert(output.includes('(id, name, city, score, active)'), 'output column list is (id, name, city, score, active)');
  t.assert(output.includes("101, 'Maya O''Connor', 'Seattle', 97.5, TRUE"), "first row escaped/quoted correctly: 101, 'Maya O''Connor', 'Seattle', 97.5, TRUE");
  t.assert(output.includes("102, 'Jonas Becker', 'Hamburg', 88, FALSE"), 'second row Hamburg FALSE correct');
  t.assert(output.includes("103, 'Priya Nair', 'Bengaluru', 91, TRUE"), 'third row Priya Nair Bengaluru correct');
  const insertCount = (output.match(/INSERT INTO customers/g) || []).length;
  t.assert(insertCount === 3, `exactly 3 INSERT statements (got ${insertCount})`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no error shown after run${err ? ': ' + err : ''}`);

  // Download verification if a download link is offered
  const clicked = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink: ${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  if (saved.length > 0) {
    t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
    t.assert(saved.some((d) => /\.sql$/i.test(d.name)), `download is .sql file: ${saved.map(d=>d.name).join(',')}`);
  } else {
    // Output text is primary evidence; download link may be rendered differently.
    // Note it, but do not fake - output assertions above are the pass criteria.
    t.note('no download captured via harness; relying on verified output text');
    t.assert(output.length > 100, 'output text non-empty as primary result (no download captured)');
  }
}
