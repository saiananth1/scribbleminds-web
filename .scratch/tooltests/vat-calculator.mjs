export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/VAT|GST|Sales Tax/i.test(h || ''), `heading mentions VAT/GST/Sales Tax: ${h}`);

  // Verify controls present by field name
  const amountCount = await t.page.locator('input[name="amount"]').count();
  const rateCount = await t.page.locator('input[name="rate"]').count();
  t.assert(amountCount > 0, 'amount input present');
  t.assert(rateCount > 0, 'rate input present');
  const btnCount = await t.page.getByRole('button', { name: 'Calculate Tax' }).count();
  t.assert(btnCount > 0, 'Calculate Tax button present');

  // Primary real use case with OWN realistic custom input (not Try sample):
  // Net price 250 at 20% VAT.
  // Expected add: tax 50.00, gross 300.00
  // Expected extract from gross 250: net 208.33 (250/1.2), tax 41.67
  await t.fill('amount', '250');
  await t.fill('rate', '20');

  const amtVal = await t.page.locator('input[name="amount"]').inputValue();
  const rateVal = await t.page.locator('input[name="rate"]').inputValue();
  t.assert(amtVal === '250', `amount filled 250 (got ${amtVal})`);
  t.assert(rateVal === '20', `rate filled 20 (got ${rateVal})`);

  await t.clickButton('Calculate Tax');

  // Poll for expected output (workbench may be async/live)
  let output = '';
  for (let i = 0; i < 40; i++) {
    await t.page.waitForTimeout(500);
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    }).catch(() => '');
    if (output.includes('300.00')) break;
    const err = await t.errorText().catch(() => '');
    if (err) break;
  }
  t.note(`output: ${output.slice(0, 500)}`);
  const errText = await t.errorText().catch(() => '');
  t.assert(!errText, `no tool error${errText ? ': ' + errText : ''}`);
  t.assert(output.length > 0, 'output non-empty after Calculate Tax');
  t.assert(output.includes('Add VAT to net amount'), 'output contains Add VAT row');
  t.assert(output.includes('Extract VAT from gross amount'), 'output contains Extract VAT row');
  t.assert(output.includes('300.00'), 'gross after adding 20% to 250 is 300.00');
  t.assert(output.includes('50.00'), 'added tax 20% of 250 is 50.00');
  t.assert(output.includes('208.33'), 'extracted net from 250 gross at 20% is 208.33');
  t.assert(output.includes('41.67'), 'extracted tax from 250 gross at 20% is 41.67');
  t.assert(output.includes('250.00'), 'net/gross amount 250.00 present');

  await t.page.waitForTimeout(500);
  await t.screenshot().catch(() => {});
}
