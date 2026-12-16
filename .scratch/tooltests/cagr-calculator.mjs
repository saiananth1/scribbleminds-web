export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/CAGR/i.test(h || ''), `heading mentions CAGR: ${h}`);

  // Verify controls present (labels + primary button)
  const body1 = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/Initial value/i.test(body1), 'Initial value control label present');
  t.assert(/Ending value/i.test(body1), 'Ending value control label present');
  t.assert(/Years/i.test(body1), 'Years control label present');
  t.assert(/Calculate CAGR/i.test(body1), 'Calculate CAGR button present');

  // Count number inputs named start/end/years
  const fieldNames = await t.page.evaluate(() =>
    [...document.querySelectorAll('input[name="start"], input[name="end"], input[name="years"]')].map((e) => e.getAttribute('name'))
  );
  t.note(`fields found: ${fieldNames.join(',')}`);
  t.assert(fieldNames.includes('start') && fieldNames.includes('end') && fieldNames.includes('years'), 'start/end/years inputs present by name');

  // Custom realistic case: 25,000 -> 50,000 over 4 years (doubling)
  // Expected CAGR = (2^(1/4)-1)*100 = 18.9207115...% => meta 18.92%, row 18.921%
  const expectedCalc = (Math.pow(50000 / 25000, 1 / 4) - 1) * 100;
  t.note(`expected CAGR computed: ${expectedCalc.toFixed(6)}`);
  t.assert(Math.abs(expectedCalc - 18.9207) < 0.001, 'precomputed expected CAGR ~18.9207%');

  await t.fill('start', '25000');
  await t.fill('end', '50000');
  await t.fill('years', '4');

  const vals = await t.page.evaluate(() => ({
    start: document.querySelector('input[name="start"]')?.value,
    end: document.querySelector('input[name="end"]')?.value,
    years: document.querySelector('input[name="years"]')?.value,
  }));
  t.note(`input values after fill: ${JSON.stringify(vals)}`);
  t.assert(vals.start === '25000' && vals.end === '50000' && vals.years === '4', 'custom inputs set to 25000/50000/4');

  // Run the way a customer would
  await t.clickButton('Calculate CAGR');

  // Poll until output reflects OUR custom input (not placeholder/default 13.09%)
  let combined = '';
  let output = '';
  let meta = '';
  for (let i = 0; i < 40; i++) {
    output = await t.outputText();
    meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
    combined = `${output}\n${meta || ''}`;
    if (/18\.92/.test(combined)) break;
    // also give waitSettled semantics a chance but don't rely on placeholder
    await t.page.waitForTimeout(250);
  }
  t.note(`output: ${output.slice(0, 600)}`);
  t.note(`meta: ${(meta || '').slice(0, 300)}`);

  const err = await t.errorText();
  t.assert(!err, `no tool error (got: ${err || 'none'})`);
  t.assert(/18\.92/.test(combined), 'output/meta contains 18.92% CAGR for 25000->50000/4y');
  t.assert(/18\.921%?/.test(combined) || /18\.92/.test(combined), 'output contains 18.921% row or 18.92% meta');
  t.assert(!/13\.09/.test(combined), 'output is not default values (13.09% would be 10000->18500/5y)');
  t.assert(/25,?000/.test(combined), 'output shows start value 25,000');
  t.assert(/50,?000/.test(combined), 'output shows end value 50,000');
  t.assert(!/Enter input or click Try sample/i.test(output), 'placeholder replaced by real result');
  t.assert(output.length > 20, 'output non-empty with result table/details');

  // Optionally capture downloads if any (calc tools usually text-only)
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  const saved = await t.saveDownloads();
  t.note(`download clicked=${dlClicked} saved=${JSON.stringify(saved)}`);
  // Download not required for this calc tool; text assertion above is primary.
  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 0), 'any download(s) non-empty');
  }
}
