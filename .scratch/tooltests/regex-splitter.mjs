export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/regex splitter/i.test(heading), `heading is Regex Splitter (got: ${heading})`);

  // Verify expected controls present before filling
  const controls = {};
  for (const name of ['input', 'pattern', 'flags']) {
    controls[name] = await t.page.locator(`[name="${name}"]`).count();
  }
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.input >= 1, 'input textarea present');
  t.assert(controls.pattern >= 1, 'pattern field present');
  t.assert(controls.flags >= 1, 'flags field present');

  const btnCount = await t.page.getByRole('button', { name: /Regex Splitter/i }).count();
  t.note(`primary button count: ${btnCount}`);
  t.assert(btnCount >= 1, '"Regex Splitter" primary button present');

  const getOutput = async () => {
    return (await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '') : '';
    }).catch(() => '')) || '';
  };

  const waitForIncludes = async (needle, ms = 20000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (out.includes(needle)) return out;
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  // PRIMARY custom scenario (not Try sample): split a realistic contact list
  // of email addresses separated inconsistently by comma/semicolon + space.
  const customInput = 'alice@example.com, bob.test@mail.org; carol@shop.io, dave@site.net';
  const customPattern = '[,;]\\s*';
  const customFlags = 'g';
  const expected1 = [
    'alice@example.com',
    'bob.test@mail.org',
    'carol@shop.io',
    'dave@site.net',
  ].join('\n---\n');

  await t.fill('input', customInput);
  await t.fill('pattern', customPattern);
  await t.fill('flags', customFlags);

  const inputVal = await t.page.locator('[name="input"]').first().inputValue().catch(() => '');
  const patternVal = await t.page.locator('[name="pattern"]').first().inputValue().catch(() => '');
  t.assert(inputVal === customInput, `input value applied (got: ${inputVal})`);
  t.assert(patternVal === customPattern, `pattern value applied (got: ${patternVal})`);

  await t.clickButton('Regex Splitter');

  // Poll until output reflects OUR custom input (waitSettled can match placeholder)
  let output = await waitForIncludes('dave@site.net', 20000);
  const body = await t.page.locator('body').innerText().catch(() => '');
  const err = await t.errorText();
  t.note(`output1: ${JSON.stringify(output.slice(0, 600))}`);
  t.note(`error1: ${err || '(none)'}`);

  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);
  t.assert(output.length > 0, 'output non-empty after Regex Splitter run');
  t.assert((output + body).includes('Split into 4 part(s)'), 'meta reports Split into 4 part(s)');
  t.assert(output.includes(expected1), `output is exact split on "[,;]\\\\s*" joined by --- separators`);
  t.assert(output.includes('alice@example.com') && output.includes('bob.test@mail.org') && output.includes('carol@shop.io') && output.includes('dave@site.net'), 'all four email parts present');

  // SECOND custom scenario: split log-like text on a numeric pattern, proving
  // it is a real regex split (not a literal delimiter).
  const custom2 = 'Invoice 101 due soon; Invoice 202 overdue; Invoice 303 paid';
  const pattern2 = '\\d+';
  const expected2 = [
    'Invoice ',
    ' due soon; Invoice ',
    ' overdue; Invoice ',
    ' paid',
  ].join('\n---\n');

  await t.fill('input', custom2);
  await t.fill('pattern', pattern2);
  await t.fill('flags', 'g');
  await t.clickButton('Regex Splitter');

  let output2 = await waitForIncludes('due soon', 20000);
  t.note(`output2: ${JSON.stringify(output2.slice(0, 600))}`);
  const body2 = await t.page.locator('body').innerText().catch(() => '');
  const err2 = await t.errorText();
  t.assert(!err2, `no tool error on second run${err2 ? ': ' + err2 : ''}`);
  t.assert(output2.includes(expected2), 'second run splits on numeric regex \\d+ with exact expected parts');
  // digits themselves are the delimiters and must not remain as standalone parts
  t.assert(!output2.includes('101') && !output2.includes('202') && !output2.includes('303'), 'delimiters (101/202/303) removed from split output');
  t.assert((output2 + body2).includes('Split into 4 part(s)'), 'second run meta reports Split into 4 part(s)');
}
