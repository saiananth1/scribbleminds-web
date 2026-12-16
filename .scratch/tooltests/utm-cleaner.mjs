export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/UTM Cleaner/i.test(h), `heading is UTM Cleaner (got: ${h.trim()})`);

  // Verify primary controls exist
  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount >= 1, `input textarea present (count=${textareaCount})`);
  const runBtn = await t.page.getByRole('button', { name: 'UTM Cleaner' }).count();
  t.assert(runBtn >= 1, `primary UTM Cleaner button present (count=${runBtn})`);

  // Custom realistic customer URL: real product params to keep + tracking params to strip
  const customUrl =
    'https://shop.example.com/products/blue-running-shoes?size=9&utm_source=instagram&utm_medium=cpc&utm_campaign=spring-sale&gclid=abc123&utm_term=running+shoes&color=blue&fbclid=xyz#reviews';
  const expected = 'https://shop.example.com/products/blue-running-shoes?size=9&color=blue#reviews';

  await t.fill('input', customUrl);
  // sanity: field actually contains our custom value before running
  const filledVal = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filledVal === customUrl, 'custom URL filled into textarea');

  await t.clickButton('UTM Cleaner');

  // Poll until output reflects OUR custom input (avoid false-positive on placeholder)
  let output = '';
  let error = '';
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    output = (await t.outputText().catch(() => '')) || '';
    if (!output) {
      output = await t.page.locator('[data-wb-output]').first().textContent().catch(() => '') || '';
    }
    error = await t.errorText().catch(() => '') || '';
    if (error) break;
    if (output && output.includes('shop.example.com')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output: ${output.slice(0, 500)}`);
  t.note(`error: ${error}`);

  t.assert(!error, `no tool error (got: ${error || 'none'})`);
  t.assert(!!output, 'output non-empty after run');
  t.assert(output.includes(expected), `output contains exactly cleaned URL: ${expected}`);
  t.assert(output.includes('size=9'), 'preserves legitimate param size=9');
  t.assert(output.includes('color=blue'), 'preserves legitimate param color=blue');
  t.assert(!output.includes('utm_source'), 'output strips utm_source');
  t.assert(!output.includes('utm_medium'), 'output strips utm_medium (in URL portion)');
  t.assert(!output.includes('utm_campaign'), 'output strips utm_campaign (in URL portion)');
  t.assert(!output.includes('gclid=abc123'), 'output strips gclid value');
  t.assert(!output.includes('fbclid=xyz'), 'output strips fbclid value');

  // If a download link exists, exercise it; text tools may not provide one — not required.
  const hadDownload = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${hadDownload}`);
  if (hadDownload) {
    const dl = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(dl)}`);
    // only assert if downloads were actually captured
    if (dl.length) t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty');
  }
}
