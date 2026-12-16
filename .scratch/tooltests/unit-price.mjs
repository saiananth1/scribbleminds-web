export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/unit price/i.test(h || ''), `heading mentions unit price: ${h}`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/Total price/.test(bodyText), 'Total price label present');
  t.assert(/Weight \/ count \/ volume/.test(bodyText), 'quantity label present');
  t.assert(/Compute Unit Price/.test(bodyText), 'Compute Unit Price button present');

  const priceCount = await t.page.locator('input[name="price"]').count();
  const qtyCount = await t.page.locator('input[name="quantity"]').count();
  t.assert(priceCount > 0, `price input present (${priceCount})`);
  t.assert(qtyCount > 0, `quantity input present (${qtyCount})`);

  // Primary real use case: compare a $9.99 pack of 300 (e.g. grams / count)
  // Expected: 9.99 / 300 = 0.0333 per unit; per 100 = USD 3.33
  await t.fill('price', '9.99');
  await t.fill('quantity', '300');

  const pv = await t.page.locator('input[name="price"]').inputValue().catch(() => '');
  const qv = await t.page.locator('input[name="quantity"]').inputValue().catch(() => '');
  t.assert(pv === '9.99', `price field filled with 9.99 (got ${pv})`);
  t.assert(qv === '300', `quantity field filled with 300 (got ${qv})`);

  await t.clickButton(/Compute Unit Price/i);

  // Poll until output reflects OUR custom input (avoid placeholder/default false-positive)
  let out = '';
  let fullText = '';
  for (let i = 0; i < 30; i++) {
    await t.page.waitForTimeout(500);
    out = await t.outputText();
    fullText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    if (/0\.0333/.test(out) || /0\.0333/.test(fullText)) break;
    const err = await t.errorText();
    if (err) { t.note(`error during poll: ${err}`); break; }
  }
  t.note(`output: ${out.slice(0, 500)}`);

  t.assert(!/Enter input or click Try sample/i.test(out), 'output is not placeholder text');
  t.assert(/0\.0333/.test(out) || /0\.0333/.test(fullText), 'per-unit price 0.0333 present for 9.99/300');
  t.assert(/3\.33/.test(out) || /3\.33/.test(fullText), 'per-100 price 3.33 present (USD 3.33)');
  t.assert(!/0\.02598/.test(out), 'default per-unit 0.02598 not shown (custom input took effect)');

  const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  t.note(`meta: ${meta}`);
  t.assert(/0\.0333/.test(`${out} ${fullText} ${meta}`), 'meta/output confirms 0.0333 per unit');

  const errText = await t.errorText();
  t.assert(!errText, `no tool error (got: ${errText})`);
}
