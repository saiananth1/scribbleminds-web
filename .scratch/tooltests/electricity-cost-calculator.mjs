export default async function run(t) {
  await t.goto();

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/Electricity Cost/i.test(h), `heading mentions Electricity Cost: "${h.trim()}"`);

  // Controls present with expected labels
  const wattsCount = await t.page.locator('input[name="watts"]').count();
  const hoursCount = await t.page.locator('input[name="hours"]').count();
  const rateCount = await t.page.locator('input[name="rate"]').count();
  t.assert(wattsCount > 0, `watts input present (count=${wattsCount})`);
  t.assert(hoursCount > 0, `hours input present (count=${hoursCount})`);
  t.assert(rateCount > 0, `rate input present (count=${rateCount})`);

  const bodyBefore = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Power draw \(Watts\)/i.test(bodyBefore), 'label "Power draw (Watts)" visible');
  t.assert(/Hours per day/i.test(bodyBefore), 'label "Hours per day" visible');
  t.assert(/Rate \(\$ \/ kWh\)/i.test(bodyBefore), 'label "Rate ($ / kWh)" visible');

  const actionBtn = t.page.getByRole('button', { name: /Calculate Energy Cost/i }).first();
  t.assert((await actionBtn.count()) > 0, 'primary "Calculate Energy Cost" button present');

  // PRIMARY real use case with OWN realistic input:
  // 1500W appliance (space heater / window AC) running 8 h/day at $0.25/kWh
  // Expected: 1.5 kW * 8h = 12 kWh/day
  //   Daily cost   = 12 * 0.25        = USD 3.00
  //   Monthly (30d)= 360 kWh          = USD 90.00
  //   Yearly       = 4380 kWh         = USD 1,095.00
  // Defaults would be 6 kWh/day, USD 1.08/day, USD 32.40/month.
  await t.fill('watts', '1500');
  await t.fill('hours', '8');
  await t.fill('rate', '0.25');

  const wattsVal = await t.page.locator('input[name="watts"]').first().inputValue().catch(() => '');
  const hoursVal = await t.page.locator('input[name="hours"]').first().inputValue().catch(() => '');
  const rateVal = await t.page.locator('input[name="rate"]').first().inputValue().catch(() => '');
  t.note(`filled watts=${wattsVal} hours=${hoursVal} rate=${rateVal}`);
  t.assert(String(wattsVal) === '1500', `watts field value is 1500 (got "${wattsVal}")`);
  t.assert(String(hoursVal) === '8', `hours field value is 8 (got "${hoursVal}")`);
  t.assert(String(rateVal) === '0.25', `rate field value is 0.25 (got "${rateVal}")`);

  await t.clickButton(/Calculate Energy Cost/i);

  // Poll until output reflects OUR custom input (avoid placeholder/default false-positive)
  let output = '';
  let body = '';
  let sawExpected = false;
  for (let i = 0; i < 40; i++) {
    output = await t.outputText().catch(() => '');
    body = await t.page.locator('body').innerText().catch(() => '');
    const combined = `${output}\n${body}`;
    if (/USD 90\.00/.test(combined) && /USD 3\.00/.test(combined)) {
      sawExpected = true;
      break;
    }
    // also bail early on error text appearing in output stage
    const errEarly = await t.errorText().catch(() => '');
    if (errEarly && i > 4) break;
    await t.page.waitForTimeout(500);
  }
  const combined = `${output}\n${body}`;
  t.note(`outputText: ${output.slice(0, 500)}`);
  t.note(`sawExpected=${sawExpected}`);

  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'unknown' }));
  t.note(`waitSettled after poll: ${settled.kind} ${settled.error || ''}`);

  t.assert(sawExpected, 'output reflects custom input (contains USD 3.00 daily and USD 90.00 monthly)');
  t.assert(/12/.test(output) || /12/.test(combined), 'output/body contains 12 kWh daily value');
  t.assert(/USD 3\.00/.test(combined), 'daily cost is USD 3.00 (12 kWh * $0.25)');
  t.assert(/USD 90\.00/.test(combined), 'monthly cost is USD 90.00 (360 kWh * $0.25)');
  t.assert(/1,095\.00/.test(combined) || /1095/.test(combined), 'yearly cost is USD 1,095.00 (4380 kWh * $0.25)');
  t.assert(/Daily/i.test(combined), 'output includes Daily row/section');
  t.assert(/Monthly/i.test(combined), 'output includes Monthly row/section');
  t.assert(/Yearly/i.test(combined), 'output includes Yearly row/section');
  // Default-placeholder guard: defaults (1200W/5h/$0.18) give USD 1.08/day & USD 32.40/month.
  // If those were the only figures, our custom calc did not run.
  t.assert(!/USD 1\.08/.test(output), 'output is not default placeholder (no USD 1.08 daily)');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error displayed${err ? `: ${err}` : ''}`);

  // Downloads are optional for this calculator; try gracefully but do not require.
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  const dls = await t.saveDownloads().catch(() => []);
  t.note(`download link clicked=${dlClicked} downloads=${JSON.stringify(dls)}`);
  if (dls.length) {
    t.assert(dls.every((d) => d.bytes > 0), 'any download(s) non-empty');
  }
}
