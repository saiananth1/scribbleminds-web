export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.assert(/speed/i.test(heading), `heading is Speed converter: "${heading.trim()}"`);
  t.note(`heading: ${heading.trim()}`);

  // Controls present
  const valueCount = await t.page.locator('input[name="value"][data-wb-field]').count();
  const fromCount = await t.page.locator('select[name="from"][data-wb-field]').count();
  const toCount = await t.page.locator('select[name="to"][data-wb-field]').count();
  const btnCount = await t.page.getByRole('button', { name: 'Convert Speed' }).count();
  t.assert(valueCount === 1, `speed value input present (count=${valueCount})`);
  t.assert(fromCount === 1, `from select present (count=${fromCount})`);
  t.assert(toCount === 1, `to select present (count=${toCount})`);
  t.assert(btnCount >= 1, `Convert Speed button present (count=${btnCount})`);

  // Realistic custom input (not default 100 km/h -> mph):
  // US highway speed 65 mph converted to km/h.
  // Source factors: mph=0.44704 m/s, km/h=1/3.6 m/s
  // base = 65*0.44704 = 29.0576 m/s; km/h = 29.0576/(1/3.6) = 104.60736 -> fmt4 104.6074
  const fmt4 = (n) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(n);
  const baseMs = 65 * 0.44704;
  const expectedKmh = fmt4(baseMs / (1 / 3.6)); // 104.6074
  const expectedMs = fmt4(baseMs); // 29.0576
  const expectedKnot = fmt4(baseMs / 0.514444);
  const expectedFts = fmt4(baseMs / 0.3048);
  t.note(`expected: 65 mph = ${expectedKmh} km/h (m/s ${expectedMs}, knot ${expectedKnot}, ft/s ${expectedFts})`);
  t.assert(expectedKmh === '104.6074', `independent expected math 65mph->${expectedKmh} km/h`);

  await t.fill('value', '65');
  await t.fill('from', 'mph');
  await t.fill('to', 'km/h');

  const fromVal = await t.page.locator('select[name="from"]').inputValue().catch(() => '');
  const toVal = await t.page.locator('select[name="to"]').inputValue().catch(() => '');
  const valVal = await t.page.locator('input[name="value"]').inputValue().catch(() => '');
  t.assert(valVal === '65', `value field set to 65 (got ${valVal})`);
  t.assert(fromVal === 'mph', `from select set to mph (got ${fromVal})`);
  t.assert(toVal === 'km/h', `to select set to km/h (got ${toVal})`);

  // Run the way a customer would: primary action button
  await t.clickButton('Convert Speed');

  // Poll until meta+output reflects OUR custom input (not default 100 km/h placeholder/auto-run)
  let combined = '';
  let meta = '';
  let output = '';
  for (let i = 0; i < 50; i++) {
    meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
    output = (await t.outputText()) || '';
    combined = `${meta || ''} ${output}`;
    if (combined.includes(expectedKmh) && combined.includes('65')) break;
    await t.page.waitForTimeout(300);
  }
  t.note(`meta: ${(meta || '').trim()}`);
  t.note(`output(first 600): ${output.slice(0, 600)}`);

  const err = await t.errorText();
  t.assert(!err, `no error shown${err ? `: ${err}` : ''}`);
  t.assert(combined.includes(expectedKmh), `output contains correctly converted ${expectedKmh} km/h`);
  t.assert(combined.includes('65') && /mph/.test(combined) && /km\/h/.test(combined), `output/meta mentions 65 mph -> km/h conversion`);
  t.assert(/65\s*mph\s*=\s*104\.6074\s*km\/h/.test(combined), `meta exact phrase "65 mph = 104.6074 km/h"`);
  // Rows table should list all units with correct equivalents for 65 mph
  t.assert(combined.includes(expectedMs), `m/s row value ${expectedMs} correct`);
  t.assert(combined.includes(expectedKnot), `knot row value ${expectedKnot} correct`);
  t.assert(combined.includes(expectedFts), `ft/s row value ${expectedFts} correct`);
  t.assert(/m\/s/.test(combined) && /knot/.test(combined) && /ft\/s/.test(combined), `output table lists m/s, knot, ft/s units`);
  // Guard against stale default result still being primary meta
  t.assert(!/100\s*km\/h\s*=/.test((meta || '').trim()), `meta is not stale default 100 km/h result (meta="${(meta || '').trim()}")`);
}
