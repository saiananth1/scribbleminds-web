export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /discount calculator/i.test(h), `heading is Discount Calculator (got "${h}")`);

  const body = await t.page.locator('body').innerText();
  t.assert(/original price/i.test(body), 'Original price label/control present');
  t.assert(/discount \(%\)/i.test(body), 'Discount (%) label/control present');
  const runCount = await t.page.getByRole('button', { name: 'Calculate Discount' }).count();
  t.assert(runCount > 0, 'Calculate Discount primary button present');

  const priceCount = await t.page.locator('input[name="price"]').count();
  const rateCount = await t.page.locator('input[name="rate"]').count();
  t.assert(priceCount > 0, 'price input (name=price) present');
  t.assert(rateCount > 0, 'rate input (name=rate) present');

  // PRIMARY customer case: headphones list $240 at 35% off -> save $84.00, pay $156.00
  await t.fill('price', '240');
  await t.fill('rate', '35');
  const priceVal = await t.page.locator('input[name="price"]').inputValue();
  const rateVal = await t.page.locator('input[name="rate"]').inputValue();
  t.assert(priceVal === '240', `price field filled with 240 (got ${priceVal})`);
  t.assert(rateVal === '35', `rate field filled with 35 (got ${rateVal})`);

  await t.clickButton('Calculate Discount');
  await t.page.waitForTimeout(600);

  // Poll for expected output (auto-run also fires on input)
  let out = '';
  for (let i = 0; i < 30; i++) {
    out = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-output]');
      return el ? el.textContent || '' : '';
    });
    if (/156/.test(out) && /240/.test(out)) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`output1: ${out.replace(/\s+/g, ' ').trim().slice(0, 400)}`);
  const meta1 = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  t.note(`meta1: ${meta1}`);
  t.assert(/240\.00/.test(out), 'output shows Original Price 240.00');
  t.assert(/35%/.test(out) && /84\.00/.test(out), 'output shows Discount (35%) -84.00 savings');
  t.assert(/156\.00/.test(out), 'output shows Final Price 156.00 (240 - 35%)');
  t.assert(/156/.test(meta1 || ''), `meta shows Final price 156 (got "${meta1}")`);
  const err1 = await t.errorText();
  t.assert(!err1, `no error after first calculation (err="${err1}")`);

  // SECOND custom case, also as a customer would: $80 item at 10% off -> save $8.00, pay $72.00
  await t.fill('price', '80');
  await t.fill('rate', '10');
  await t.clickButton('Calculate Discount');
  await t.page.waitForTimeout(600);
  out = '';
  for (let i = 0; i < 30; i++) {
    out = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-output]');
      return el ? el.textContent || '' : '';
    });
    if (/72\.00/.test(out) && /Discount \(10%\)/.test(out)) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`output2: ${out.replace(/\s+/g, ' ').trim().slice(0, 400)}`);
  t.assert(/80\.00/.test(out), 'second case shows Original Price 80.00');
  t.assert(/Discount \(10%\)/.test(out) && /8\.00/.test(out), 'second case shows Discount (10%) -8.00');
  t.assert(/72\.00/.test(out), 'second case shows Final Price 72.00 (80 - 10%)');

  // Edge sanity: 0% discount leaves price unchanged
  await t.fill('price', '59.99');
  await t.fill('rate', '0');
  await t.clickButton('Calculate Discount');
  await t.page.waitForTimeout(600);
  out = '';
  for (let i = 0; i < 30; i++) {
    out = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-output]');
      return el ? el.textContent || '' : '';
    });
    if (/59\.99/.test(out) && /Discount \(0%\)/.test(out)) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`output3: ${out.replace(/\s+/g, ' ').trim().slice(0, 400)}`);
  t.assert(/59\.99/.test(out), '0% case shows price 59.99 unchanged');
  t.assert(/Discount \(0%\)/.test(out), '0% case labels Discount (0%)');
}
