export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.assert(/curl converter/i.test(heading), `heading is cURL Converter (got: ${heading.trim().slice(0, 80)})`);
  t.note(`heading: ${heading.trim()}`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount >= 1, `curl input textarea present (count=${textareaCount})`);

  const targetCount = await t.page.locator('select[name="target"]').count();
  t.assert(targetCount >= 1, `target select present (count=${targetCount})`);

  const runBtnCount = await t.page.getByRole('button', { name: /cURL Converter/i }).count();
  t.assert(runBtnCount >= 1, `primary cURL Converter button present (count=${runBtnCount})`);

  // Realistic CUSTOM input (not the sample): PUT order update with distinctive markers.
  const customUrl = 'https://api.acme-shop.example/v2/orders/98765?priority=urgent';
  const customToken = 'CUSTOMTOKEN-ZQ987';
  const customSku = 'WIDGET-7341';
  const customCurl =
    `curl -X PUT ${customUrl} ` +
    `-H "Authorization: Bearer ${customToken}" ` +
    `-H "Content-Type: application/json" ` +
    `-H "X-Request-Id: req-acme-7341" ` +
    `-d '{"sku":"${customSku}","qty":7,"priority":"urgent"}'`;

  await t.fill('input', customCurl);
  const filledVal = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filledVal.includes(customSku) && filledVal.includes(customUrl), 'textarea holds my custom curl (sku + url)');
  t.note(`filled curl snippet: ${filledVal.slice(0, 160)}`);

  // Convert to Python first (distinctive transformation).
  await t.fill('target', 'python');
  const targetVal = await t.page.locator('select[name="target"]').first().inputValue().catch(() => '');
  t.assert(targetVal === 'python', `target select set to python (got: ${targetVal})`);

  await t.clickButton(/cURL Converter/i);

  // Poll until output reflects MY custom input (avoid placeholder false-positive).
  let out = '';
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    out = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-output]');
      return el ? (el.textContent || '') : '';
    }).catch(() => '');
    if (out.includes(customSku) && out.includes(customToken)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`python output (first 400): ${out.slice(0, 400).replace(/\s+/g, ' ')}`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error after python conversion${err ? `: ${err}` : ''}`);
  t.assert(out.includes('import requests'), 'python output contains "import requests"');
  t.assert(out.includes('requests.request') && out.includes('"PUT"'), 'python output uses PUT via requests.request');
  t.assert(out.includes(customUrl), 'python output contains exact custom URL');
  t.assert(out.includes(customToken), 'python output contains exact Authorization token CUSTOMTOKEN-ZQ987');
  t.assert(out.includes(customSku), 'python output contains exact body SKU WIDGET-7341');
  t.assert(out.includes('X-Request-Id') && out.includes('req-acme-7341'), 'python output contains X-Request-Id header value');

  // Second customer-style check: same custom curl -> fetch (default target).
  await t.fill('target', 'fetch');
  await t.clickButton(/cURL Converter/i);
  let out2 = '';
  const deadline2 = Date.now() + 20000;
  while (Date.now() < deadline2) {
    out2 = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-output]');
      return el ? (el.textContent || '') : '';
    }).catch(() => '');
    if (out2.includes(`fetch("${customUrl}"`) && out2.includes(customSku)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`fetch output (first 400): ${out2.slice(0, 400).replace(/\s+/g, ' ')}`);
  t.assert(out2.includes(`fetch("${customUrl}"`), 'fetch output contains fetch("<customUrl>")');
  t.assert(out2.includes('"PUT"'), 'fetch output contains method "PUT"');
  t.assert(out2.includes(customToken) && out2.includes(customSku), 'fetch output contains token + SKU from custom curl');
}
