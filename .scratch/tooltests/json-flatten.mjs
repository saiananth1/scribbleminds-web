export default async function run(t) {
  await t.goto();

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/flatten/i.test(heading || ''), `heading mentions flatten: ${heading}`);
  t.assert(/nested json/i.test(heading || ''), `heading mentions nested JSON: ${heading}`);

  // Controls present before any action: a textarea (the Nested JSON input)
  // and the primary action button.
  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount >= 1, `at least one textarea input present (count=${textareaCount})`);

  const flattenBtn = t.page.getByRole('button', { name: /Flatten JSON/i }).first();
  t.assert(await flattenBtn.count() > 0, 'Flatten JSON primary button present');

  // Custom realistic input — NOT the built-in sample (app.name/Scribbleminds).
  const custom = {
    customer: {
      name: 'Maya Patel',
      address: { city: 'Portland', zip: '97205', coords: { lat: 45.5152, lng: -122.6784 } },
      orders: [
        { id: 'A-1042', total: 129.5, shipped: true },
        { id: 'A-1049', total: 42, shipped: false },
      ],
    },
    meta: { priority: true, source: 'web-storefront' },
  };
  const customJson = JSON.stringify(custom, null, 2);

  await t.fill('input', customJson);

  // Verify the field actually holds our custom text before submitting.
  const filledVal = await t.page.locator('textarea[name="input"], textarea').first().inputValue().catch(() => '');
  t.assert(filledVal.includes('Maya Patel'), 'input textarea holds custom nested JSON');

  await t.clickButton(/Flatten JSON/i);

  // Poll until output reflects OUR custom input (waitSettled alone can
  // false-positive on placeholder/default output).
  let output = '';
  let lastErr = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    output = await t.outputText();
    lastErr = await t.errorText();
    if (lastErr) break;
    if (
      output.includes('customer.name') &&
      output.includes('Maya Patel') &&
      output.includes('customer.address.city') &&
      output.includes('customer.orders[0].id')
    ) break;
    await t.page.waitForTimeout(500);
  }

  t.note(`output(first 500): ${(output || '').slice(0, 500)}`);
  t.note(`error: ${lastErr || ''}`);
  t.assert(!lastErr, `no tool error after Flatten JSON${lastErr ? ': ' + lastErr : ''}`);
  t.assert(output.length > 0, 'output text non-empty after flatten');

  // Semantic checks: correct dot-notation keys, bracket array indices, values.
  t.assert(output.includes('"customer.name": "Maya Patel"'), 'flattened customer.name = Maya Patel');
  t.assert(output.includes('"customer.address.city": "Portland"'), 'flattened customer.address.city = Portland');
  t.assert(output.includes('"customer.address.zip": "97205"'), 'flattened customer.address.zip = 97205');
  t.assert(output.includes('"customer.address.coords.lat": 45.5152'), 'flattened deeply nested customer.address.coords.lat = 45.5152');
  t.assert(output.includes('"customer.orders[0].id": "A-1042"'), 'array flattened as customer.orders[0].id = A-1042');
  t.assert(output.includes('"customer.orders[0].total": 129.5'), 'customer.orders[0].total = 129.5');
  t.assert(output.includes('"customer.orders[1].id": "A-1049"'), 'customer.orders[1].id = A-1049');
  t.assert(output.includes('"customer.orders[1].shipped": false'), 'customer.orders[1].shipped = false');
  t.assert(output.includes('"meta.priority": true'), 'meta.priority = true');
  t.assert(output.includes('"meta.source": "web-storefront"'), 'meta.source = web-storefront');

  // Output must be flat: no remaining nested object/array values for customer/meta,
  // and must parse as JSON with the expected flat keys.
  let parsed = null;
  try { parsed = JSON.parse(output); } catch (e) { t.note(`parse error: ${e}`); }
  t.assert(parsed !== null && typeof parsed === 'object', 'output parses as JSON object');
  if (parsed) {
    t.assert(!('customer' in parsed), 'top-level "customer" key flattened away');
    t.assert(!('meta' in parsed) || typeof parsed !== 'object' || !('source' in (parsed.meta || {})), 'no nested meta object remains');
    t.assert(Object.keys(parsed).length >= 10, `flattened key count >=10 (got ${Object.keys(parsed).length})`);
    // Sample-only guard: our custom values must not be the sample's.
    t.assert(!output.includes('app.name'), 'output is not the built-in sample');
    const vals = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(vals)}`);
    // Text output is the primary result for this tool; a download, if any, must be non-empty.
    if (vals.length) t.assert(vals.every((d) => d.bytes > 0), 'any download(s) non-empty');
  }

  await t.screenshot().catch(() => {});
}
