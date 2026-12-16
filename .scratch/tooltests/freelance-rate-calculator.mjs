export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = (await t.heading()) || '';
  t.note(`heading=${h.trim()}`);
  t.assert(/Freelance Hourly Rate Calculator/i.test(h), `heading is Freelance Hourly Rate Calculator: "${h.trim()}"`);
  t.assert(/Freelance/i.test(h) && /Rate/i.test(h), 'heading mentions Freelance Rate');

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.note(`body snippet=${bodyText.slice(0, 900).replace(/\s+/g, ' ')}`);

  for (const label of ['Target annual income', 'Annual overhead / expenses', 'Billable hours per year']) {
    t.assert(bodyText.includes(label), `control label present: ${label}`);
  }
  for (const name of ['annual', 'expenses', 'billableHours']) {
    const cnt = await t.page.locator(`input[name="${name}"], [name="${name}"]`).count();
    t.assert(cnt > 0, `${name} field present by name`);
  }
  const btnCount = await t.page.getByRole('button', { name: /Calculate Rate/i }).count();
  t.assert(btnCount > 0, 'primary Calculate Rate button present');

  async function readCombined() {
    return t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      const meta = document.querySelector('[data-wb-meta]');
      return `${meta ? meta.textContent || '' : ''} ${o ? o.textContent || '' : ''}`.replace(/\s+/g, ' ').trim();
    }).catch(() => '');
  }
  async function readRows() {
    return t.page.evaluate(() => {
      const rows = [...document.querySelectorAll('[data-wb-output] table tr')];
      return rows.map((tr) => [...tr.children].map((c) => (c.textContent || '').trim()));
    }).catch(() => []);
  }
  async function waitForCombined(needle, timeoutMs = 15000) {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < timeoutMs) {
      out = await readCombined();
      if (out.includes(needle)) return out;
      await t.page.waitForTimeout(250);
    }
    t.note(`waitForCombined timeout needle=${needle} last=${out.slice(0, 600)}`);
    return out;
  }

  async function runCase({ annual, expenses, hours, expectedTotal, expectedRate, expectedDay }, label) {
    await t.fill('annual', String(annual));
    await t.fill('expenses', String(expenses));
    await t.fill('billableHours', String(hours));

    const vals = await t.page.evaluate(() => {
      const get = (n) => {
        const el = document.querySelector(`[name="${n}"]`);
        return el ? el.value : '(missing)';
      };
      return { annual: get('annual'), expenses: get('expenses'), billableHours: get('billableHours') };
    });
    t.note(`${label} filled=${JSON.stringify(vals)}`);
    t.assert(String(vals.annual) === String(annual), `${label}: annual filled ${annual} (got ${vals.annual})`);
    t.assert(String(vals.expenses) === String(expenses), `${label}: expenses filled ${expenses} (got ${vals.expenses})`);
    t.assert(String(vals.billableHours) === String(hours), `${label}: billableHours filled ${hours} (got ${vals.billableHours})`);

    // Run the way a customer would: click primary action
    await t.clickButton(/Calculate Rate/i);
    await t.page.waitForTimeout(500);

    // Poll for expected rate (outputText is inside [data-wb-output]; meta is separate)
    let out = await waitForCombined(expectedRate, 15000);
    await t.page.waitForTimeout(400);
    out = await readCombined();
    const rows = await readRows();
    t.note(`${label} combined=${out.slice(0, 900)} rows=${JSON.stringify(rows)}`);
    const err = await t.errorText().catch(() => '');
    t.note(`${label} errorText="${err || ''}"`);

    t.assert(!err, `${label}: no error text after calculation`);
    t.assert(out.includes(expectedRate), `${label}: output/meta contains expected rate ${expectedRate}/hr`);
    t.assert(out.includes(expectedDay), `${label}: output contains expected day rate ${expectedDay} (8h)`);
    t.assert(out.includes(expectedTotal), `${label}: output contains target+expenses total ${expectedTotal}`);
    t.assert(/Suggested rate/i.test(out), `${label}: meta labels Suggested rate`);
    t.assert(/Minimum Hourly Rate/i.test(out), `${label}: output labels Minimum Hourly Rate`);
    t.assert(/Day Rate \(8h\)/i.test(out), `${label}: output labels Day Rate (8h)`);
    t.assert(/Target Income \+ Expenses/i.test(out), `${label}: output labels Target Income + Expenses`);

    if (rows.length >= 3) {
      t.assert(rows.some((r) => /Minimum Hourly Rate/.test(r.join(' ')) && r.join(' ').includes(expectedRate)), `${label}: Minimum Hourly Rate row = ${expectedRate}: ${JSON.stringify(rows)}`);
      t.assert(rows.some((r) => /Day Rate/.test(r.join(' ')) && r.join(' ').includes(expectedDay)), `${label}: Day Rate row = ${expectedDay}: ${JSON.stringify(rows)}`);
      t.assert(rows.some((r) => /Target Income/.test(r.join(' ')) && r.join(' ').includes(expectedTotal)), `${label}: Target+Expenses row = ${expectedTotal}: ${JSON.stringify(rows)}`);
    } else {
      t.note(`${label}: <3 table rows (rows=${rows.length}); relying on combined meta+output`);
    }
    return out;
  }

  // PRIMARY realistic custom case (NOT defaults 90000/6000/1200 -> 80.00/hr, 640.00/day):
  // Part-time freelance designer wanting $66,000 salary-equivalent,
  // $9,000/year overhead (software, home office, insurance), 1,000 billable hrs/year
  // Total = 66,000 + 9,000 = 75,000.00 ; Rate = 75,000/1,000 = 75.00/hr ; Day = 75*8 = 600.00
  await runCase({
    annual: 66000, expenses: 9000, hours: 1000,
    expectedTotal: '75,000.00', expectedRate: '75.00', expectedDay: '600.00',
  }, 'primary');

  // SECOND custom case to prove recalculation (not stale/default):
  // annual 85000 + expenses 7500 = 92500.00 ; /1100 = 84.0909... -> 84.09/hr ; Day 672.727 -> 672.73
  const second = await runCase({
    annual: 85000, expenses: 7500, hours: 1100,
    expectedTotal: '92,500.00', expectedRate: '84.09', expectedDay: '672.73',
  }, 'second');
  t.assert(!second.includes('75.00/hr') || second.includes('84.09'), 'second result replaces primary rate (not stale)');

  const dl = await t.saveDownloads().catch(() => []);
  t.note(`downloads=${JSON.stringify(dl || [])}`);
  // Calculator outputs table/meta, no download expected. If one happened, check non-empty.
  if (dl && dl.length) t.assert(dl.every((d) => d.bytes > 0), 'any downloads non-empty');
}
