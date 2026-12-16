export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.assert(/curl/i.test(h), `heading mentions cURL: ${h.trim()}`);
  t.note(`heading: ${h.trim()}`);

  // Controls present
  const urlCount = await t.page.locator('input[name="url"]').count();
  const methodCount = await t.page.locator('select[name="method"]').count();
  const bodyCount = await t.page.locator('textarea[name="body"]').count();
  t.assert(urlCount >= 1, 'Endpoint URL input (name=url) present');
  t.assert(methodCount >= 1, 'HTTP method select (name=method) present');
  t.assert(bodyCount >= 1, 'JSON body textarea (name=body) present');

  const buildBtn = t.page.getByRole('button', { name: /Build cURL/i }).first();
  t.assert((await buildBtn.count()) >= 1, 'Build cURL primary button present');

  const bodyTextPre = await t.page.locator('body').innerText();
  t.assert(/Endpoint URL/i.test(bodyTextPre), 'Endpoint URL label visible');
  t.assert(/HTTP method/i.test(bodyTextPre), 'HTTP method label visible');
  t.assert(/JSON request body/i.test(bodyTextPre), 'JSON request body label visible');

  // Custom realistic input — distinct from default (POST https://api.example.com/v1/items)
  // and from the Try-sample (POST .../documents {"format":"pdf","local":true})
  const customUrl = 'https://api.acme.example/v2/invoices/inv-curltest-8842?notify=true';
  const customBodyObj = {
    invoice_id: 'inv-curltest-8842',
    amount_cents: 129900,
    currency: 'USD',
    memo: 'curl-marker-8842',
    customer_email: 'billing@acme.example',
  };
  const customBody = JSON.stringify(customBodyObj);

  await t.fill('url', customUrl);
  await t.fill('method', 'PATCH');
  await t.fill('body', customBody);

  // Read back field values to confirm our input stuck
  const urlVal = await t.page.locator('input[name="url"]').first().inputValue().catch(() => '');
  const methodVal = await t.page.locator('select[name="method"]').first().inputValue().catch(() => '');
  const bodyVal = await t.page.locator('textarea[name="body"]').first().inputValue().catch(() => '');
  t.assert(urlVal === customUrl, `url field value matches custom input: ${urlVal}`);
  t.assert(methodVal === 'PATCH', `method field value is PATCH: ${methodVal}`);
  t.assert(bodyVal.includes('curl-marker-8842'), `body field contains custom marker: ${bodyVal.slice(0, 120)}`);
  t.note(`filled url=${urlVal} method=${methodVal}`);

  // Run the tool the way a customer would
  await t.clickButton(/Build cURL/i);

  // Poll until output reflects OUR custom input (avoid placeholder false-positive from waitSettled)
  let output = '';
  const started = Date.now();
  while (Date.now() - started < 15000) {
    output = await t.outputText();
    if (output.includes('curl-marker-8842') && output.includes(customUrl)) break;
    const errEarly = await t.errorText();
    if (errEarly) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`output after poll (${Date.now() - started}ms): ${output.slice(0, 500)}`);

  const err = await t.errorText();
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);

  // Semantic verification of generated command
  t.assert(output.length > 0, 'output is non-empty');
  t.assert(!/Enter input or click Try sample/i.test(output), 'output is not placeholder text');
  t.assert(/curl\s+-X\s+PATCH/.test(output), `output starts with curl -X PATCH: ${output.slice(0, 120)}`);
  t.assert(output.includes(`"${customUrl}"`), 'output contains custom endpoint URL in quotes');
  t.assert(output.includes('Content-Type: application/json'), 'output contains JSON Content-Type header');
  t.assert(output.includes('-H'), 'output contains -H header flag');
  t.assert(output.includes('-d'), 'output contains -d data flag for PATCH body');
  t.assert(output.includes('curl-marker-8842'), 'output contains custom body marker curl-marker-8842');
  t.assert(output.includes('inv-curltest-8842'), 'output contains custom invoice_id from body');
  t.assert(output.includes('129900'), 'output contains custom amount_cents 129900');
  t.assert(output.includes('billing@acme.example'), 'output contains custom customer_email');

  // Multi-line formatting expected from builder (backslash continuations)
  t.assert(output.includes('\\'), 'output uses line-continuation backslashes (multi-line curl)');

  // Must NOT be the sample/default leftover
  t.assert(!output.includes('api.example.com/v1/documents'), 'output is not Try-sample URL');
  t.assert(!output.includes('"format":"pdf"'), 'output is not Try-sample body');
}
