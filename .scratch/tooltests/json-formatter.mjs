import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.assert(/JSON Formatter/i.test(h), `heading is JSON Formatter (got: ${h.trim()})`);

  const hasInput = await t.page.locator('textarea[name="input"]').count();
  t.assert(hasInput > 0, 'JSON input textarea present');
  const hasIndent = await t.page.locator('select[name="indent"]').count();
  t.assert(hasIndent > 0, 'Indentation select present');
  const hasSort = await t.page.locator('input[name="sortKeys"]').count();
  t.assert(hasSort > 0, 'Sort-keys checkbox present');
  const hasFormat = await t.page.getByRole('button', { name: /Format JSON/i }).count();
  t.assert(hasFormat > 0, 'Format JSON button present');

  // Realistic customer payload: minified, keys deliberately out of order.
  const raw = JSON.stringify({
    zebra: 1,
    orderId: 'ORD-8421',
    customer: { name: 'Maya Patel', email: 'maya@example.com' },
    items: [{ sku: 'SKU-7', qty: 2, price: 19.5 }],
    total: 39,
    currency: 'USD',
  });

  await t.fill('input', raw);
  await t.fill('indent', '4');
  await t.page.locator('input[name="sortKeys"]').check();
  t.note(`filled custom minified JSON len=${raw.length}, indent=4, sortKeys=true`);

  await t.clickButton('Format JSON');
  // waitSettled() returns immediately on placeholder output text, so poll for real result.
  let pollOut = '';
  try {
    await t.page.waitForFunction(() => {
      const el = document.querySelector('[data-wb-output]');
      const txt = el ? (el.textContent || '') : '';
      const err = document.querySelector('[data-wb-error]');
      return txt.includes('ORD-8421') || (err && err.textContent && err.textContent.trim().length > 0 && !txt.includes('Enter input'));
    }, null, { timeout: 20000 });
  } catch (_) {}
  pollOut = await t.page.locator('[data-wb-output]').textContent().catch(() => '');
  const errTxt = await t.page.locator('[data-wb-error]').textContent().catch(() => '');
  t.note(`polled output preview: ${(pollOut || '').slice(0, 300).replace(/\s+/g, ' ')} error=${(errTxt || '').trim()}`);
  t.assert(!(errTxt || '').trim(), 'no error after Format JSON');
  t.assert(!!pollOut && pollOut.includes('ORD-8421'), 'produced output after Format JSON');

  const outRaw = await t.page.locator('[data-wb-output]').textContent().catch(() => '');
  const output = (outRaw || '').trim();
  t.note(`output preview: ${output.slice(0, 300).replace(/\s+/g, ' ')}`);
  t.assert(output.length > 0, 'output text non-empty');
  t.assert(output.includes('ORD-8421'), 'output contains orderId ORD-8421');
  t.assert(output.includes('Maya Patel'), 'output contains customer name Maya Patel');
  t.assert(output.includes('"currency": "USD"'), 'output contains currency USD');
  t.assert(output.includes('\n    "currency"'), 'output pretty-printed with 4-space indent');

  // Sorted top-level keys A-Z: currency < customer < items < orderId < total < zebra
  const idx = (k) => output.indexOf(`"${k}"`);
  t.assert(idx('currency') >= 0 && idx('currency') < idx('customer') && idx('customer') < idx('items') && idx('items') < idx('orderId') && idx('orderId') < idx('total') && idx('total') < idx('zebra'),
    'top-level keys sorted A-Z in output');

  // Semantic parse of the JSON object in the output
  let parsed = null;
  try {
    const start = output.indexOf('{');
    const end = output.lastIndexOf('}');
    parsed = JSON.parse(output.slice(start, end + 1));
  } catch (_) {}
  t.assert(!!parsed, 'output contains parseable JSON object');
  if (parsed) {
    t.assert(parsed.orderId === 'ORD-8421', 'parsed orderId is ORD-8421');
    t.assert(parsed.customer && parsed.customer.name === 'Maya Patel' && parsed.customer.email === 'maya@example.com', 'parsed customer fields correct');
    t.assert(Array.isArray(parsed.items) && parsed.items[0].sku === 'SKU-7' && parsed.items[0].qty === 2 && parsed.items[0].price === 19.5, 'parsed items correct');
    t.assert(parsed.total === 39 && parsed.currency === 'USD', 'parsed total/currency correct');
  }

  // Download verification
  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured');
  t.assert(saved.some((d) => d.bytes > 0), 'download non-empty');
  t.assert(saved.some((d) => /formatted\.json/i.test(d.name)), 'download named formatted.json');

  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'json-formatter', 'formatted.json');
  let fileText = '';
  try { fileText = fs.readFileSync(dlPath, 'utf8'); } catch (e) { t.note(`read download failed: ${e.message}`); }
  t.assert(fileText.length > 0, 'saved formatted.json non-empty on disk');
  let dlParsed = null;
  try { dlParsed = JSON.parse(fileText); } catch (_) {}
  t.assert(!!dlParsed && dlParsed.orderId === 'ORD-8421' && dlParsed.customer?.name === 'Maya Patel', 'downloaded JSON semantically correct');
  t.assert(fileText.includes('\n    "currency"'), 'downloaded JSON pretty-printed 4-space');
}
