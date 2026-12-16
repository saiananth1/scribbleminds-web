export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/regex tester/i.test(heading), `heading is Regex Tester (got: ${heading.trim()})`);

  // Verify the expected controls are present before filling them.
  const controls = {};
  for (const name of ['pattern', 'flags', 'input', 'replace']) {
    controls[name] = await t.page.locator(`[name="${name}"]`).count();
  }
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.pattern >= 1, 'pattern field present');
  t.assert(controls.flags >= 1, 'flags field present');
  t.assert(controls.input >= 1, 'test string field present');
  t.assert(controls.replace >= 1, 'replacement field present');
  const runBtnCount = await t.page.getByRole('button', { name: /Test Regex/i }).count();
  t.assert(runBtnCount >= 1, 'Test Regex primary button present');

  // Custom realistic scenario (not just Try sample): find order numbers,
  // inspect capture groups + indices, and rewrite them via $1 replacement.
  const pattern = 'ORD-(\\d{5})';
  const flags = 'g';
  const input = 'Orders ORD-10482 shipped, ORD-20391 pending, ORD-10482 duplicate check.';
  const replace = 'ORDER-$1';

  await t.fill('pattern', pattern);
  await t.fill('flags', flags);
  await t.fill('input', input);
  await t.fill('replace', replace);

  const patternVal = await t.page.locator('[name="pattern"]').first().inputValue();
  const inputVal = await t.page.locator('[name="input"]').first().inputValue();
  t.assert(patternVal === pattern, `pattern value applied (got: ${patternVal})`);
  t.assert(inputVal === input, 'test string value applied');

  await t.clickButton('Test Regex');

  // Poll for the computed output (waitSettled alone can match the placeholder).
  let output = '';
  let body = '';
  for (let i = 0; i < 30; i++) {
    await t.page.waitForTimeout(500);
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '') : '';
    }).catch(() => '');
    if (output.includes('ORDER-10482') && output.includes('--- Replaced Output ---')) break;
  }
  body = await t.page.locator('body').innerText().catch(() => '');
  const err = await t.errorText();
  t.note(`output(first 500): ${(output || '').slice(0, 500)}`);
  t.note(`error: ${err || '(none)'}`);

  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
  t.assert(body.includes('3 match(es)'), 'meta reports 3 match(es)');
  t.assert((output + body).includes('[7] "ORD-10482" groups=["10482"]'), 'first match at index 7 with group 10482');
  t.assert((output + body).includes('[26] "ORD-20391" groups=["20391"]'), 'second match at index 26 with group 20391');
  t.assert((output + body).includes('[45] "ORD-10482" groups=["10482"]'), 'third match at index 45 with group 10482');
  t.assert(output.includes('--- Replaced Output ---'), 'replaced-output section present');
  t.assert(
    output.includes('Orders ORDER-10482 shipped, ORDER-20391 pending, ORDER-10482 duplicate check.'),
    'replacement rewrites all order numbers via $1'
  );
}
