export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(/XML Formatter/i.test(h), `heading is XML Formatter: ${h.trim()}`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount >= 1, `XML input textarea present (count=${textareaCount})`);

  const runCount = await t.page.getByRole('button', { name: /XML Formatter/i }).count();
  t.assert(runCount >= 1, `primary XML Formatter button present (count=${runCount})`);

  const trySampleCount = await t.page.getByRole('button', { name: /Try sample/i }).count();
  t.assert(trySampleCount >= 1, `Try sample button present (count=${trySampleCount})`);

  // PRIMARY real use case: pretty-print a realistic single-line library catalog XML
  // with unique markers that do NOT appear in the built-in sample.
  const customXml =
    '<library name="City Archive"><book id="BK-101"><title>Zebra Tales</title><author>Mira Chen</author><available>true</available></book><book id="BK-102"><title>Orchard Atlas</title><author>Jonas Park</author><available>false</available></book></library>';

  await t.fill('input', customXml);
  const filled = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filled === customXml, 'custom XML entered verbatim in textarea');
  t.assert(filled.includes('Zebra Tales'), 'custom marker in textarea before run');

  // Run the way a customer would: click the primary action button.
  await t.clickButton('XML Formatter');

  // Poll until output reflects OUR custom input (waitSettled alone can
  // false-positive on the placeholder/default preview).
  let out = '';
  let meta = '';
  const start = Date.now();
  while (Date.now() - start < 20000) {
    out = await t.outputText();
    meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
    if (out && out.includes('Zebra Tales') && out.includes('Mira Chen')) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`polled output: ${JSON.stringify((out || '').slice(0, 600))}`);
  t.note(`meta: ${JSON.stringify((meta || '').trim())}`);

  const err = await t.errorText();
  t.assert(!err, `no error shown after run${err ? `: ${err}` : ''}`);
  t.assert(out.length > 0, 'output text non-empty after formatting custom XML');

  // Semantic content: all custom values survive, correctly transformed.
  t.assert(out.includes('<library name="City Archive">'), 'output contains root <library name="City Archive">');
  t.assert(out.includes('id="BK-101"') && out.includes('id="BK-102"'), 'output contains both book ids BK-101 and BK-102');
  t.assert(out.includes('Zebra Tales') && out.includes('Orchard Atlas'), 'output contains both custom titles');
  t.assert(out.includes('Mira Chen') && out.includes('Jonas Park'), 'output contains both custom authors');
  t.assert(out.includes('<available>') && out.includes('true') && out.includes('false'), 'output preserves availability values true/false');
  t.assert((out.match(/<book /g) || []).length === 2, 'output has exactly two <book> elements');
  t.assert((out.match(/<\/library>/g) || []).length === 1, 'output has closing </library>');

  // Pretty-printing: single-line input becomes multi-line 2-space indented output.
  t.assert(out !== customXml.trim(), 'output differs from single-line input (was reformatted)');
  t.assert(out.includes('\n'), 'output is multi-line');
  t.assert(/\n {2}<book /.test(out), 'book tags indented 2 spaces on their own lines');
  t.assert(/\n {4}<title>/.test(out), 'title tags indented 4 spaces on their own lines');
  t.assert(/\n {4}<\/book>/.test(out) || /\n {2}<\/book>/.test(out), 'closing book tag on its own indented line');
  const lineCount = out.split('\n').filter((l) => l.trim().length > 0).length;
  t.assert(lineCount >= 12, `pretty-printed output has >=12 non-empty lines (got ${lineCount})`);

  // Order/structure preserved: first book before second book in output.
  t.assert(out.indexOf('BK-101') >= 0 && out.indexOf('BK-101') < out.indexOf('BK-102'), 'books in original order BK-101 before BK-102');
  t.assert(out.indexOf('<library') >= 0 && out.indexOf('<library') < out.indexOf('Zebra Tales'), 'root opens before first title');

  t.assert(/Formatted XML/i.test(meta || ''), `meta reports Formatted XML: ${(meta || '').trim()}`);
}
