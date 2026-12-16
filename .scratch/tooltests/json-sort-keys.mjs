export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/JSON Recursive Key Sorter/i.test(heading || ''), `heading is JSON Recursive Key Sorter: ${heading}`);

  // Controls: JSON object textarea (name=input) and "Sort Keys" button
  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  const anyTextarea = await t.page.locator('textarea').count();
  t.assert(textareaCount >= 1 || anyTextarea >= 1, `JSON input textarea present (named=${textareaCount} any=${anyTextarea})`);
  const sortBtnCount = await t.page.getByRole('button', { name: /Sort Keys/i }).count();
  t.assert(sortBtnCount >= 1, `Sort Keys button present (count=${sortBtnCount})`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/JSON object/.test(bodyText), 'label "JSON object" visible');

  // PRIMARY real use case (custom, not Try sample {"z":1,"a":{"d":4,"b":2}}):
  // An unsorted invoice payload; keys must be sorted recursively, values preserved.
  const custom = JSON.stringify({
    zeta: 99,
    customer: {
      name: 'Mira Patel',
      address: { zip: '94107', street: '123 Market St', city: 'San Francisco' },
      id: 1842,
    },
    items: [
      { sku: 'KB-77', price: 79.5, qty: 2 },
      { price: 12, sku: 'MS-01', qty: 1 },
    ],
    currency: 'USD',
    total: 171,
  });

  if (textareaCount >= 1) {
    await t.fill('input', custom);
  } else {
    await t.fillFirstTextarea(custom);
  }

  const filled = await t.page.locator('textarea[name="input"]').first().inputValue().catch(async () => {
    return await t.page.locator('textarea').first().inputValue().catch(() => '');
  });
  t.note(`filled length=${(filled || '').length} preview=${(filled || '').slice(0, 120)}`);
  t.assert((filled || '').includes('Mira Patel'), 'input field holds custom Mira Patel payload');

  async function getOutput() {
    const ot = await t.outputText().catch(() => '');
    return ot || '';
  }
  // Poll until output reflects OUR custom input (waitSettled alone can false-positive on placeholder)
  async function pollForCustom(ms = 20000) {
    const start = Date.now();
    let last = '';
    while (Date.now() - start < ms) {
      last = await getOutput();
      if (last.includes('Mira Patel') && last.includes('94107')) return last;
      await t.page.waitForTimeout(300);
    }
    return last;
  }

  await t.clickButton(/Sort Keys/i);
  const settled = await t.waitSettled(30000);
  t.note(`settled: ${settled.kind} error=${settled.error || ''}`);
  const output = await pollForCustom(20000);
  t.note(`output: ${output.slice(0, 800)}`);

  t.assert(settled.kind !== 'error', `no tool error after Sort Keys (kind=${settled.kind} err=${settled.error || ''})`);
  t.assert(output.length > 0, 'output non-empty');
  t.assert(output.includes('Mira Patel'), 'output contains custom value Mira Patel (reflects custom input, not placeholder/sample)');
  t.assert(output.includes('123 Market St'), 'output contains nested street value');

  // Semantic ordered-key checks via raw text positions
  const idx = (s) => output.indexOf(`"${s}"`);
  t.assert(idx('currency') >= 0 && idx('customer') > idx('currency') && idx('items') > idx('customer') && idx('total') > idx('items') && idx('zeta') > idx('total'),
    `top-level keys in alphabetical order in text: currency=${idx('currency')} customer=${idx('customer')} items=${idx('items')} total=${idx('total')} zeta=${idx('zeta')}`);
  t.assert(idx('address') >= 0 && idx('address') < idx('id') && idx('id') < idx('name'),
    `customer keys sorted address<id<name: ${idx('address')},${idx('id')},${idx('name')}`);
  t.assert(idx('city') >= 0 && idx('city') < idx('street') && idx('street') < idx('zip'),
    `address keys sorted city<street<zip: ${idx('city')},${idx('street')},${idx('zip')}`);

  // Parse output JSON and verify structure / values / nested array sorting
  let parsed = null;
  let parseErr = '';
  try {
    const startBrace = output.indexOf('{');
    const endBrace = output.lastIndexOf('}');
    parsed = JSON.parse(output.slice(startBrace, endBrace + 1));
  } catch (e) {
    parseErr = String(e);
  }
  t.assert(!!parsed, `output parses as JSON (err=${parseErr})`);
  if (parsed) {
    t.assert(JSON.stringify(Object.keys(parsed)) === JSON.stringify(['currency', 'customer', 'items', 'total', 'zeta']),
      `parsed top-level keys sorted: ${Object.keys(parsed).join(',')}`);
    t.assert(JSON.stringify(Object.keys(parsed.customer)) === JSON.stringify(['address', 'id', 'name']),
      `parsed customer keys sorted: ${Object.keys(parsed.customer).join(',')}`);
    t.assert(JSON.stringify(Object.keys(parsed.customer.address)) === JSON.stringify(['city', 'street', 'zip']),
      `parsed address keys sorted: ${Object.keys(parsed.customer.address).join(',')}`);
    t.assert(Array.isArray(parsed.items) && parsed.items.length === 2, 'items array preserved with 2 entries');
    if (Array.isArray(parsed.items) && parsed.items[0]) {
      t.assert(JSON.stringify(Object.keys(parsed.items[0])) === JSON.stringify(['price', 'qty', 'sku']),
        `parsed items[0] keys sorted: ${Object.keys(parsed.items[0]).join(',')}`);
      t.assert(parsed.items[0].sku === 'KB-77' && parsed.items[0].price === 79.5 && parsed.items[0].qty === 2,
        `items[0] values preserved: ${JSON.stringify(parsed.items[0])}`);
    }
    t.assert(parsed.customer.name === 'Mira Patel' && parsed.customer.id === 1842, 'customer values preserved');
    t.assert(parsed.customer.address.city === 'San Francisco' && parsed.customer.address.zip === '94107', 'address values preserved');
    t.assert(parsed.currency === 'USD' && parsed.total === 171 && parsed.zeta === 99, 'top-level scalar values preserved');
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no final error text (got: ${err})`);

  // Optional download capture if a download link is offered for sorted JSON
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  if (dlClicked) {
    const saved = await t.saveDownloads().catch(() => []);
    t.note(`downloads: ${JSON.stringify(saved)}`);
    if (saved.length) {
      t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
    }
  } else {
    t.note('no download link offered; output-text verification used');
  }

  await t.screenshot();
}
