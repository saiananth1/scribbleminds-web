export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Fuel/i.test(heading), `heading mentions Fuel: ${heading}`);

  const bodyText = await t.page.evaluate(() => document.body.innerText);
  t.assert(/Trip distance/.test(bodyText), 'Trip distance label present');
  t.assert(/Consumption/.test(bodyText), 'Consumption label present');
  t.assert(/Fuel price/.test(bodyText), 'Fuel price label present');
  t.assert(/Calculate Fuel Cost/.test(bodyText), 'Calculate Fuel Cost button present');

  const distCount = await t.page.locator('input[name="distance"]').count();
  const effCount = await t.page.locator('input[name="efficiency"]').count();
  const priceCount = await t.page.locator('input[name="price"]').count();
  t.assert(distCount >= 1, `distance input present (count=${distCount})`);
  t.assert(effCount >= 1, `efficiency input present (count=${effCount})`);
  t.assert(priceCount >= 1, `price input present (count=${priceCount})`);

  // PRIMARY real use case with OWN realistic custom input (not defaults 300/8/1.65)
  // 450 km, 7.5 L/100km, $1.80/L -> fuel = 4.5*7.5 = 33.75 L, cost = 33.75*1.8 = 60.75
  const expectedFuel = '33.75';
  const expectedCost = '60.75';
  t.note(`expected fuel ${expectedFuel} L cost USD ${expectedCost} for 450km/7.5L100km/1.80`);
  t.assert(expectedFuel !== '24', 'expected fuel differs from default 24L');

  await t.fill('distance', '450');
  await t.fill('efficiency', '7.5');
  await t.fill('price', '1.8');

  const dVal = await t.page.locator('input[name="distance"]').first().inputValue();
  const eVal = await t.page.locator('input[name="efficiency"]').first().inputValue();
  const pVal = await t.page.locator('input[name="price"]').first().inputValue();
  t.assert(dVal === '450', `distance filled 450 (got ${dVal})`);
  t.assert(eVal === '7.5', `efficiency filled 7.5 (got ${eVal})`);
  t.assert(pVal === '1.8', `price filled 1.8 (got ${pVal})`);

  // Run the way a customer would
  await t.clickButton(/Calculate Fuel Cost/);

  // Poll until output reflects OUR custom input (avoid false-positive on defaults)
  let output = '';
  let meta = '';
  let body = '';
  for (let i = 0; i < 50; i++) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    }).catch(() => '');
    meta = await t.page.evaluate(() => {
      const m = document.querySelector('[data-wb-meta]');
      return m ? (m.textContent || '').trim() : '';
    }).catch(() => '');
    body = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    const combined = `${output} ${meta} ${body}`;
    if (combined.includes(expectedFuel) && combined.includes(expectedCost)) break;
    await t.page.waitForTimeout(300);
  }

  t.note(`meta: ${meta}`);
  t.note(`output: ${output.slice(0, 500)}`);

  const errorText = await t.page.evaluate(() => {
    const e = document.querySelector('[data-wb-error], #tool-form-error, [role="alert"]');
    return e ? (e.textContent || '').trim() : '';
  }).catch(() => '');
  // Only fail on visible error text that looks like an error; alert role may be empty container
  t.note(`errorText raw: ${errorText.slice(0, 200)}`);

  const combined = `${output} ${meta} ${body}`;
  t.assert(output.length > 0 || meta.length > 0, 'output/meta non-empty');
  t.assert(combined.includes(expectedFuel), `output contains expected fuel ${expectedFuel} L`);
  t.assert(combined.includes(expectedCost), `output contains expected cost ${expectedCost}`);
  t.assert(/Fuel Needed/i.test(combined), 'output shows Fuel Needed row/label');
  t.assert(/Total Trip Cost/i.test(combined), 'output shows Total Trip Cost row/label');
  // Ensure we didn't just get default output (24 / 39.6) as the only result
  t.assert(!output.includes('Fuel needed: 24') && !meta.includes('Fuel needed: 24'), 'output is not default 24L placeholder');

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
}
