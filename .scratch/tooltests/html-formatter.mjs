export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /HTML Formatter/i.test(h), `heading is HTML Formatter: ${h}`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, 'HTML input textarea[name=input] present');
  const runBtnCount = await t.page.getByRole('button', { name: /HTML Formatter/i }).count();
  t.assert(runBtnCount > 0, 'primary HTML Formatter run button present');
  const sampleCount = await t.page.getByRole('button', { name: 'Try sample' }).count();
  t.assert(sampleCount > 0, 'Try sample button present');

  // Custom realistic messy one-line HTML (own input, NOT the sample)
  const customInput =
    '<html><head><title>QA Report QX-7291</title></head><body>' +
    '<header class="site-header"><h1>Quarterly Update QX-7291</h1><p>Welcome back, Maya Patel.</p></header>' +
    '<main><section id="summary"><h2>Summary</h2>' +
    '<ul><li>Revenue up 12%</li><li>New customers: 431</li></ul>' +
    '<img src="chart.png" alt="Revenue chart QX-7291">' +
    '<p>Details inside.</p></section></main>' +
    '<footer>Prepared for QA-7291 review</footer></body></html>';

  // Expected 2-space-indented output per formatMarkup semantics (text on its own line, void <img> not indented further)
  const expectedLines = [
    '<html>',
    '  <head>',
    '    <title>',
    '      QA Report QX-7291',
    '    </title>',
    '  </head>',
    '  <body>',
    '    <header class="site-header">',
    '      <h1>',
    '        Quarterly Update QX-7291',
    '      </h1>',
    '      <p>',
    '        Welcome back, Maya Patel.',
    '      </p>',
    '    </header>',
    '    <main>',
    '      <section id="summary">',
    '        <h2>',
    '          Summary',
    '        </h2>',
    '        <ul>',
    '          <li>',
    '            Revenue up 12%',
    '          </li>',
    '          <li>',
    '            New customers: 431',
    '          </li>',
    '        </ul>',
    '        <img src="chart.png" alt="Revenue chart QX-7291">',
    '        <p>',
    '          Details inside.',
    '        </p>',
    '      </section>',
    '    </main>',
    '    <footer>',
    '      Prepared for QA-7291 review',
    '    </footer>',
    '  </body>',
    '</html>',
  ];
  const expected = expectedLines.join('\n');

  try {
    await t.fill('input', customInput);
  } catch (e) {
    t.note(`fill by name failed (${e.message}), falling back to first textarea`);
    await t.fillFirstTextarea(customInput);
  }

  const inputValue = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(inputValue.includes('QX-7291') && inputValue.includes('Maya Patel'), 'custom QX-7291 HTML entered in textarea');
  t.assert(!inputValue.includes('\n'), 'custom input is messy single-line HTML');

  // Run the way a customer would: click primary action button
  await t.clickButton(/HTML Formatter/i);

  // Poll until output reflects OUR custom input (avoid placeholder/false-positive)
  let output = '';
  let settledKind = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    output = await t.outputText();
    const err = await t.errorText();
    if (err) { settledKind = 'error'; t.note(`error: ${err}`); break; }
    if (output && output.includes('QX-7291') && output.includes('Maya Patel')) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settledKind=${settledKind} output=\n${output.slice(0, 1500)}`);

  t.assert(settledKind === 'output', 'output reflects custom QX-7291 input (polled, not placeholder)');
  t.assert(output === expected, 'output exactly equals expected 2-space formatted HTML');
  if (output !== expected) {
    t.note(`actual  :${JSON.stringify(output)}`);
    t.note(`expected:${JSON.stringify(expected)}`);
  }
  t.assert(output.includes('\n  <head>\n    <title>\n      QA Report QX-7291\n'), 'head/title indented 2/4/6 spaces with text on own line');
  t.assert(output.includes('        Quarterly Update QX-7291'), 'h1 text at 8-space indent');
  t.assert(output.includes('            Revenue up 12%'), 'first li text at 12-space indent');
  t.assert(output.includes('            New customers: 431'), 'second li text at 12-space indent');
  t.assert(output.includes('\n        <img src="chart.png" alt="Revenue chart QX-7291">\n        <p>'), 'void <img> on own line at section depth, following <p> at same depth (img did not increase depth)');
  t.assert(output.includes('      Prepared for QA-7291 review'), 'footer text at 6-space indent');
  t.assert(output.split('\n').length === expectedLines.length, `output has ${expectedLines.length} formatted lines (got ${output.split('\n').length})`);
  t.assert(output.length > customInput.length, `formatted output (${output.length}) longer due to newlines/indentation than messy input (${customInput.length})`);
  t.assert(!output.includes('Enter input or click Try sample'), 'placeholder text replaced by real output');

  // Meta line
  const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  t.note(`meta: ${meta}`);
  t.assert(/Formatted HTML \(2-space indent\)/i.test(meta || ''), 'meta says Formatted HTML (2-space indent)');

  const errFinal = await t.errorText();
  t.assert(!errFinal, `no error shown on success${errFinal ? ': ' + errFinal : ''}`);

  // Copy button should be offered for text output
  const copyCount = await t.page.getByRole('button', { name: /Copy output/i }).count();
  t.assert(copyCount > 0, 'Copy output button present for formatted text');
}
