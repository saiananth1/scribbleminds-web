export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.assert(/area converter/i.test(heading), `heading is Area Converter: "${heading.trim()}"`);
  t.note(`heading: ${heading.trim()}`);

  // Controls present
  const valueCount = await t.page.locator('input[name="value"][data-wb-field]').count();
  const fromCount = await t.page.locator('select[name="from"][data-wb-field]').count();
  const toCount = await t.page.locator('select[name="to"][data-wb-field]').count();
  const btnCount = await t.page.getByRole('button', { name: 'Convert Area' }).count();
  t.assert(valueCount === 1, `area value input present (count=${valueCount})`);
  t.assert(fromCount === 1, `from select present (count=${fromCount})`);
  t.assert(toCount === 1, `to select present (count=${toCount})`);
  t.assert(btnCount >= 1, `Convert Area button present (count=${btnCount})`);

  // Realistic custom input (not sample/default 100 m2): a 1,500 sq ft house to m2
  // 1500 * 0.09290304 = 139.35456 exactly.
  const fmt = (n) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 }).format(n);
  const expectedMetaValue = fmt(1500 * 0.09290304); // 139.35456
  const expectedInput = fmt(1500); // 1,500
  t.note(`expected: ${expectedInput} ft2 = ${expectedMetaValue} m2`);

  await t.fill('value', '1500');
  await t.fill('from', 'ft2');
  await t.fill('to', 'm2');

  const fromVal = await t.page.locator('select[name="from"]').inputValue().catch(() => '');
  const toVal = await t.page.locator('select[name="to"]').inputValue().catch(() => '');
  const valVal = await t.page.locator('input[name="value"]').inputValue().catch(() => '');
  t.assert(valVal === '1500', `value field set to 1500 (got ${valVal})`);
  t.assert(fromVal === 'ft2', `from select set to ft2 (got ${fromVal})`);
  t.assert(toVal === 'm2', `to select set to m2 (got ${toVal})`);

  // Run the way a customer would: primary action button
  await t.clickButton('Convert Area');

  // Poll until meta+output contains the expected transformed value (auto-run on load may produce 100 m2 result first)
  let combined = '';
  let meta = '';
  let output = '';
  for (let i = 0; i < 40; i++) {
    meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
    output = (await t.outputText()) || '';
    combined = `${meta || ''} ${output}`;
    if (combined.includes(expectedMetaValue)) break;
    await t.page.waitForTimeout(300);
  }
  t.note(`meta: ${(meta || '').trim()}`);
  t.note(`output(first 500): ${output.slice(0, 500)}`);

  const err = await t.errorText();
  t.assert(!err, `no error shown${err ? `: ${err}` : ''}`);
  t.assert(combined.includes(expectedMetaValue), `output contains correctly converted ${expectedMetaValue} m2`);
  t.assert(combined.includes(expectedInput) && /ft2/.test(combined) && /m2/.test(combined), `output/meta mentions ${expectedInput} ft2 -> m2 conversion`);
  // Rows table should also list all units including acre/ha/km2 conversions for completeness
  t.assert(/acre/.test(combined) && /ha/.test(combined) && /km2/.test(combined), `output table lists other area units (acre/ha/km2)`);
  // Independently verify acre row: 139.35456 m2 / 4046.8564224 = 0.034431... -> fmt 0.034431
  const expectedAcre = fmt(139.35456 / 4046.8564224);
  t.assert(combined.includes(expectedAcre), `acre row value ${expectedAcre} correct`);

  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'unknown' }));
  t.note(`settled kind: ${settled.kind}`);
  t.assert(settled.kind === 'output' || combined.length > 0, 'tool settled with output');
}
