export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/percentile calculator/i.test(h), `heading is Percentile Calculator: ${h}`);

  const body1 = await t.page.locator('body').innerText().catch(() => '');
  t.assert((await t.page.locator('textarea[name="input"]').count()) >= 1, 'input textarea present (name=input)');
  t.assert((await t.page.locator('input[name="percentile"]').count()) === 1, 'percentile number input present (name=percentile)');
  const btnCount = await t.page.getByRole('button', { name: /Percentile Calculator/i }).count();
  t.assert(btnCount >= 1, `Percentile Calculator primary button present (count=${btnCount})`);
  t.note(`body-controls-snippet: ${body1.replace(/\s+/g, ' ').slice(0, 300)}`);

  async function readRows() {
    return t.page.evaluate(() => {
      const rows = [...document.querySelectorAll('[data-wb-output] table tr')];
      return rows.map((tr) => [...tr.children].map((c) => (c.textContent || '').trim()));
    }).catch(() => []);
  }
  async function readOutputNorm() {
    const out = await t.outputText().catch(() => '');
    if (out && !/Enter input or click Try sample/i.test(out)) return out.replace(/\s+/g, ' ');
    const body = await t.page.locator('body').innerText().catch(() => '');
    return String(body || '').replace(/\s+/g, ' ');
  }

  // PRIMARY real use case (own input, not sample):
  // A teacher pastes ten unsorted exam scores: 42,55,61,68,72,79,84,91,95,100
  // Sorted: [42,55,61,68,72,79,84,91,95,100] (n=10)
  // Linear interpolation idx=(p/100)*(n-1):
  //  P0=42.0000  P10 idx0.9=53.7000  P25 idx2.25=62.7500  P50 idx4.5=75.5000
  //  P75 idx6.75=89.2500  P90 idx8.1=95.5000  P95 idx8.55=97.7500
  //  P99 idx8.91=99.5500  P100=100.0000
  // Custom P80 idx7.2 = 91.8000 (proves custom percentile field, not default 50)
  const custom = '72, 42, 95, 61, 84, 55, 100, 68, 91, 79';
  try {
    await t.fill('input', custom);
  } catch (e) {
    t.note(`t.fill(input) failed (${e}), falling back to fillFirstTextarea`);
    await t.fillFirstTextarea(custom);
  }
  try {
    await t.fill('percentile', '80');
  } catch (e) {
    t.note(`t.fill(percentile) failed (${e})`);
  }
  const filledInput = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  const filledPct = await t.page.locator('input[name="percentile"]').first().inputValue().catch(() => '');
  t.note(`filled input=${filledInput} percentile=${filledPct}`);
  t.assert(filledInput === custom, `input textarea holds custom unsorted scores (got ${filledInput})`);
  t.assert(filledPct === '80', `percentile field holds custom 80 (got ${filledPct})`);

  await t.clickButton(/Percentile Calculator/i);

  // Poll until output reflects OUR custom input (P80=91.8000), not placeholder/default.
  let rows = [];
  let norm = '';
  let lastErr = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    rows = await readRows();
    norm = await readOutputNorm();
    lastErr = await t.errorText().catch(() => '');
    const flat = JSON.stringify(rows);
    if (flat.includes('91.8000') && flat.includes('Custom P80')) break;
    if (norm.includes('91.8000') && norm.includes('Custom P80')) break;
    if (lastErr && Date.now() > deadline - 20000) { /* keep polling a bit for output */ }
    await t.page.waitForTimeout(500);
  }
  t.note(`rows: ${JSON.stringify(rows)}`);
  t.note(`output(first 800): ${norm.slice(0, 800)}`);
  t.note(`errorText: ${lastErr}`);

  const flatRows = JSON.stringify(rows);
  const byLabel = (label) => rows.find((r) => r[0] === label);
  const hasRow = (label, val) => {
    const r = byLabel(label);
    return !!r && r[1] === val;
  };

  // If table rows are rendered, assert exact rows; otherwise fall back to output text.
  if (rows.length >= 2) {
    t.assert(rows[0] && rows[0][0] === 'Percentile' && rows[0][1] === 'Value', `header row Percentile/Value: ${JSON.stringify(rows[0])}`);
    t.assert(hasRow('P0', '42.0000'), `P0=42.0000 got ${JSON.stringify(byLabel('P0'))}`);
    t.assert(hasRow('P10', '53.7000'), `P10=53.7000 got ${JSON.stringify(byLabel('P10'))}`);
    t.assert(hasRow('P25', '62.7500'), `P25=62.7500 got ${JSON.stringify(byLabel('P25'))}`);
    t.assert(hasRow('P50', '75.5000'), `P50 median=75.5000 got ${JSON.stringify(byLabel('P50'))}`);
    t.assert(hasRow('P75', '89.2500'), `P75=89.2500 got ${JSON.stringify(byLabel('P75'))}`);
    t.assert(hasRow('P90', '95.5000'), `P90=95.5000 got ${JSON.stringify(byLabel('P90'))}`);
    t.assert(hasRow('P95', '97.7500'), `P95=97.7500 got ${JSON.stringify(byLabel('P95'))}`);
    t.assert(hasRow('P99', '99.5500'), `P99=99.5500 got ${JSON.stringify(byLabel('P99'))}`);
    t.assert(hasRow('P100', '100.0000'), `P100=100.0000 got ${JSON.stringify(byLabel('P100'))}`);
    t.assert(hasRow('Custom P80', '91.8000'), `Custom P80=91.8000 got ${JSON.stringify(byLabel('Custom P80'))}`);
  } else {
    t.note('no table rows under [data-wb-output]; falling back to text assertions');
    t.assert(/P50/.test(norm) && /75\.5000/.test(norm), 'text output P50 median 75.5000');
    t.assert(/53\.7000/.test(norm), 'text output P10 53.7000');
    t.assert(/62\.7500/.test(norm), 'text output P25 62.7500');
    t.assert(/89\.2500/.test(norm), 'text output P75 89.2500');
    t.assert(/95\.5000/.test(norm), 'text output P90 95.5000');
    t.assert(/Custom P80/.test(norm) && /91\.8000/.test(norm), 'text output Custom P80 91.8000');
    t.assert(/100\.0000/.test(norm), 'text output P100 100.0000');
  }

  t.assert(flatRows.includes('91.8000') || norm.includes('91.8000'), 'custom P80 value 91.8000 present in rendered output');
  t.assert(norm.includes('10 value') || norm.includes('75.5000'), 'meta/output confirms 10 values / median 75.5000');
  const err = await t.errorText().catch(() => '');
  t.assert(!err || norm.includes('91.8000'), `no blocking error after calculation (got: ${err})`);
}
