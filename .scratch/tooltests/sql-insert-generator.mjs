export default async function run(t) {
  await t.goto();

  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/SQL INSERT Generator/i.test(h || ''), `heading is SQL INSERT Generator (got: ${h})`);

  // Controls present (customer finds the workbench form)
  const controls = await t.page.evaluate(() => {
    const q = (sel) => document.querySelector(sel);
    const runBtn = document.querySelector('[data-wb-run]');
    return {
      input: !!q('textarea[name="input"]'),
      table: !!q('input[name="table"]'),
      mode: !!q('select[name="mode"]'),
      chunk: !!q('input[name="chunk"]'),
      runText: runBtn ? (runBtn.textContent || '').trim() : '',
      labels: [...document.querySelectorAll('label')].map((l) => (l.textContent || '').trim()),
    };
  });
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.input, 'input textarea (name=input) present');
  t.assert(controls.table, 'table name input present');
  t.assert(controls.mode, 'mode select present');
  t.assert(controls.chunk, 'rows-per-statement (chunk) input present');
  t.assert(/SQL INSERT Generator/i.test(controls.runText), `primary run button present (got: ${controls.runText})`);

  // PRIMARY real use case: custom realistic JSON -> batched INSERTs
  // Includes string, number, float, boolean, and an apostrophe needing SQL escaping.
  const records = [
    { id: 901, name: 'Priya Sharma', city: 'Pune', active: true, score: 87.5 },
    { id: 902, name: "Marcus O'Neil", city: 'Austin', active: false, score: 64 },
  ];
  await t.fill('input', JSON.stringify(records, null, 2));
  await t.fill('table', 'customers_qa777');
  await t.fill('mode', 'json');
  await t.fill('chunk', '1');

  // Verify fields actually took our custom values before running
  const fieldVals = await t.page.evaluate(() => ({
    input: document.querySelector('textarea[name="input"]')?.value || '',
    table: document.querySelector('input[name="table"]')?.value || '',
    mode: document.querySelector('select[name="mode"]')?.value || '',
    chunk: document.querySelector('input[name="chunk"]')?.value || '',
  }));
  t.note(`field values: ${JSON.stringify(fieldVals)}`);
  t.assert(fieldVals.input.includes('Priya Sharma'), 'input textarea holds custom JSON');
  t.assert(fieldVals.table === 'customers_qa777', 'table name set to customers_qa777');
  t.assert(fieldVals.mode === 'json', 'mode set to json');
  t.assert(fieldVals.chunk === '1', 'chunk set to 1');

  // Run the way a customer would: primary action button
  await t.clickButton(/SQL INSERT Generator/);

  // Poll until output reflects OUR custom input (avoid placeholder false-positive)
  let output = '';
  let error = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    output = await t.outputText();
    // Also collect any visible text in output region / body as fallback
    if (!output || !output.includes('customers_qa777')) {
      const bodyOut = await t.page.evaluate(() => {
        const el = document.querySelector('[data-wb-output]');
        return el ? (el.textContent || '') : '';
      }).catch(() => '');
      if (bodyOut) output = bodyOut;
    }
    error = await t.errorText();
    if (error) break;
    if (output.includes('customers_qa777') && output.includes('Priya Sharma')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output: ${output.slice(0, 600)}`);
  t.note(`error: ${error}`);

  t.assert(!error, `no tool error shown ${error ? ': ' + error : ''}`);
  t.assert(output.length > 0, 'output is non-empty');
  t.assert(
    output.includes('INSERT INTO customers_qa777 (id, name, city, active, score) VALUES'),
    'output has INSERT INTO customers_qa777 with correct column list',
  );
  t.assert(
    output.includes("(901, 'Priya Sharma', 'Pune', TRUE, 87.5)"),
    "first row correctly transformed: (901, 'Priya Sharma', 'Pune', TRUE, 87.5)",
  );
  t.assert(
    output.includes("(902, 'Marcus O''Neil', 'Austin', FALSE, 64)"),
    "second row correctly transformed with apostrophe escaped as '' and FALSE boolean",
  );
  const insertCount = (output.match(/INSERT INTO customers_qa777/g) || []).length;
  t.assert(insertCount === 2, `chunk=1 produces 2 INSERT statements (got ${insertCount})`);

  // If a download/copy affordance exists, try download capture as extra evidence (not required if text output is primary)
  const hasDownload = await t.page.evaluate(() =>
    [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '')),
  ).catch(() => false);
  t.note(`hasDownloadLink: ${hasDownload}`);
  if (hasDownload) {
    await t.clickDownloadLink();
    const dl = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(dl)}`);
    if (dl.length) {
      t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty');
    }
  }
}
