export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/Simple Interest/i.test(h || ''), `heading mentions Simple Interest: ${h}`);

  const body1 = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/Principal/i.test(body1), 'Principal control label present');
  t.assert(/Annual rate/i.test(body1), 'Annual rate control label present');
  t.assert(/Years/i.test(body1), 'Years control label present');
  t.assert(/Calculate Interest/i.test(body1), 'Calculate Interest button present');

  const fieldNames = await t.page.evaluate(() =>
    [...document.querySelectorAll('input[name="principal"], input[name="rate"], input[name="years"]')].map((e) => e.getAttribute('name'))
  );
  t.note(`fields found: ${fieldNames.join(',')}`);
  t.assert(fieldNames.includes('principal') && fieldNames.includes('rate') && fieldNames.includes('years'), 'principal/rate/years inputs present by name');

  // Custom realistic case: $12,000 at 7.5% for 4 years (e.g. a personal loan / deposit)
  // Interest = 12000 * 0.075 * 4 = 3600.00, Total = 15600.00
  // Defaults (5000/6/3) would give 900 / 5900, so these are distinguishable.
  const P = 12000, R = 7.5, Y = 4;
  const interest = P * (R / 100) * Y;
  const total = P + interest;
  t.note(`expected interest=${interest} total=${total}`);
  t.assert(interest === 3600 && total === 15600, 'precomputed expected 3600/15600');

  await t.fill('principal', String(P));
  await t.fill('rate', String(R));
  await t.fill('years', String(Y));

  const vals = await t.page.evaluate(() => ({
    principal: document.querySelector('input[name="principal"]')?.value,
    rate: document.querySelector('input[name="rate"]')?.value,
    years: document.querySelector('input[name="years"]')?.value,
  }));
  t.note(`input values after fill: ${JSON.stringify(vals)}`);
  t.assert(vals.principal === '12000' && vals.rate === '7.5' && vals.years === '4', 'custom inputs set to 12000/7.5/4');

  await t.clickButton('Calculate Interest');

  // Poll until output reflects OUR custom input (avoid placeholder/default false-positive)
  let combined = '';
  let output = '';
  let meta = '';
  for (let i = 0; i < 50; i++) {
    output = await t.outputText();
    meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
    combined = `${output}\n${meta || ''}`;
    if (/3,?600/.test(combined) && /15,?600/.test(combined)) break;
    await t.page.waitForTimeout(250);
  }
  t.note(`output: ${output.slice(0, 800)}`);
  t.note(`meta: ${(meta || '').slice(0, 300)}`);

  const err = await t.errorText();
  t.assert(!err, `no tool error (got: ${err || 'none'})`);
  t.assert(/3,?600(?:\.00)?/.test(combined), 'output/meta contains USD 3,600.00 interest for 12000*7.5%*4y');
  t.assert(/15,?600(?:\.00)?/.test(combined), 'output/meta contains USD 15,600.00 total');
  t.assert(/12,?000(?:\.00)?/.test(combined), 'output shows principal 12,000');
  t.assert(/Simple Interest/i.test(combined), 'output has Simple Interest row');
  t.assert(/Total Amount/i.test(combined), 'output has Total Amount row');
  t.assert(!/900(?:\.00)?/.test(combined) || /3,?600/.test(combined), 'output is not default interest 900 (or custom present)');
  // Stronger: default total 5,900 should not be the result
  t.assert(!/5,?900/.test(combined), 'output is not default total 5,900');
  t.assert(!/Enter input or click Try sample/i.test(output), 'placeholder replaced by real result');
  t.assert(output.length > 20, 'output non-empty with result table/details');

  const dlClicked = await t.clickDownloadLink().catch(() => false);
  const saved = await t.saveDownloads();
  t.note(`download clicked=${dlClicked} saved=${JSON.stringify(saved)}`);
  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 0), 'any download(s) non-empty');
  }
}
