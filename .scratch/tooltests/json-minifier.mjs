export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /JSON Minifier/i.test(h), `heading is JSON Minifier: ${h}`);

  // Controls present
  const textareaCount = await t.page.locator('textarea[name="input"], textarea').count();
  t.assert(textareaCount > 0, 'JSON input textarea present');
  const btnCount = await t.page.getByRole('button', { name: /Minify JSON/i }).count();
  t.assert(btnCount > 0, 'Minify JSON button present');

  // Custom realistic input (own payload, not sample)
  const customObj = {
    orderId: "QA-8842-ZX",
    customer: { name: "Maya Patel", tier: "gold", active: true },
    items: [
      { sku: "BOOK-441", qty: 2, price: 19.99 },
      { sku: "PEN-009", qty: 5, price: 3.5 }
    ],
    total: 54.48,
    coupon: null
  };
  const customInput = JSON.stringify(customObj, null, 2);
  const expected = JSON.stringify(customObj); // minified single-line

  t.note(`expected minified: ${expected}`);

  // Fill by field name if available, else first textarea
  try {
    await t.fill('input', customInput);
  } catch (e) {
    t.note(`fill by name failed (${e.message}), falling back to first textarea`);
    await t.fillFirstTextarea(customInput);
  }

  const inputValue = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(inputValue.includes('QA-8842-ZX'), 'custom QA order id entered in textarea');

  await t.clickButton(/Minify JSON/i);

  // Poll until output reflects OUR custom input (avoid false-positive on placeholder/default)
  let output = '';
  let settledKind = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    output = await t.outputText();
    const err = await t.errorText();
    if (err) { settledKind = 'error'; t.note(`error: ${err}`); break; }
    if (output && output.includes('QA-8842-ZX')) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settledKind=${settledKind} output=${output.slice(0, 400)}`);

  // Also try harness waitSettled for completeness if not yet
  if (!output) {
    const settled = await t.waitSettled(10000);
    t.note(`waitSettled: ${settled.kind} ${settled.error || ''}`);
    output = settled.output || await t.outputText();
  }

  t.assert(settledKind === 'output' || (output && output.includes('QA-8842-ZX')), 'output reflects custom QA order (waitSettled poll, not placeholder)');

  // Semantic verification: exactly minified form
  t.assert(output === expected, `output exactly equals JSON.stringify(parsed) minified`);
  if (output !== expected) {
    t.note(`actual  : ${output}`);
    t.note(`expected: ${expected}`);
  }
  t.assert(!output.includes('\n'), 'minified output is single-line (no newlines)');
  t.assert(output.includes('"orderId":"QA-8842-ZX"'), 'output contains compact orderId pair without spaces');
  t.assert(output.includes('"name":"Maya Patel"'), 'output contains customer name compact');
  t.assert(output.includes('"total":54.48'), 'output contains total 54.48');
  t.assert(output.length < customInput.length, `minified (${output.length}) shorter than formatted (${customInput.length})`);
  t.assert(output.length > 0, 'output non-empty');

  // Parse check: output is valid JSON semantically equal to input object
  let parsedOk = false;
  try {
    const parsed = JSON.parse(output);
    parsedOk = parsed.orderId === 'QA-8842-ZX' && parsed.customer.name === 'Maya Patel' && parsed.items.length === 2 && parsed.items[1].sku === 'PEN-009' && parsed.total === 54.48;
  } catch {}
  t.assert(parsedOk, 'output parses as JSON with correct semantic values');

  // Error text should be empty on success
  const errFinal = await t.errorText();
  t.assert(!errFinal, `no error shown on success${errFinal ? ': ' + errFinal : ''}`);

  // Try download if present (optional, not required for text tool)
  const hasDownload = await t.page.getByRole('link', { name: /Download/i }).count();
  if (hasDownload > 0) {
    await t.clickDownloadLink();
    const dl = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(dl)}`);
    if (dl.length) t.assert(dl.every(d => d.bytes > 0), 'download non-empty if present');
  } else {
    t.note('no download link expected for text output tool');
  }
}
