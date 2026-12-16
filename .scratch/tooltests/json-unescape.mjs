export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/json string unescape/i.test(heading), `heading is JSON String Unescape: ${heading}`);

  const pageText = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/Escaped JSON string/.test(pageText), 'label "Escaped JSON string" present');
  t.assert(/Unescape String/.test(pageText), 'primary action "Unescape String" present');
  t.assert(/Paste an escaped JSON string/.test(pageText), 'instructions present');

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount >= 1, `input textarea[name=input] present (count=${textareaCount})`);

  async function pollOutput(expected, timeoutMs = 20000) {
    const started = Date.now();
    let last = '';
    while (Date.now() - started < timeoutMs) {
      last = await t.outputText().catch(() => '');
      // outputText() trims; expected has no leading/trailing whitespace, so exact match works
      if (last === expected.trim()) return last;
      const err = await t.errorText().catch(() => '');
      if (err) { t.note(`error while polling: ${err}`); break; }
      await t.page.waitForTimeout(400);
    }
    return last;
  }

  // --- Primary custom case: quoted JSON string literal with \n \t \" \\ escapes ---
  const customInput = '"Hello,\\n\\t\\"Scribbleminds\\"\\nPath: C:\\\\Users\\\\alice\\\\report.pdf"';
  const expected = 'Hello,\n\t"Scribbleminds"\nPath: C:\\Users\\alice\\report.pdf';
  t.note(`custom input: ${customInput}`);
  t.note(`expected: ${JSON.stringify(expected)}`);

  await t.fill('input', customInput);
  const filled = await t.page.locator('textarea[name="input"]').first().inputValue();
  t.assert(filled === customInput, 'custom input filled into textarea');

  await t.clickButton(/Unescape String/i);
  const out1 = await pollOutput(expected);
  t.note(`output1: ${JSON.stringify(out1)}`);
  t.assert(out1 === expected.trim(), 'output exactly equals unescaped text (quoted literal)');
  t.assert(out1.includes('Hello,'), 'output contains "Hello,"');
  t.assert(out1.includes('\n\t"Scribbleminds"'), 'output contains newline+tab then quoted Scribbleminds (\\n \\t \\" decoded)');
  t.assert(out1.includes('C:\\Users\\alice\\report.pdf'), 'output contains single-backslash Windows path (\\\\ decoded)');
  t.assert(!out1.includes('\\n'), 'output does not contain literal \\n escape');
  t.assert(!(await t.errorText()), 'no error after primary run');

  // --- Second custom case: unquoted escaped content (tool wraps it in quotes) ---
  const customInput2 = 'Report ready\\nOwner: alice@example.com\\tStatus: OK';
  const expected2 = 'Report ready\nOwner: alice@example.com\tStatus: OK';
  await t.fill('input', customInput2);
  await t.clickButton(/Unescape String/i);
  const out2 = await pollOutput(expected2);
  t.note(`output2: ${JSON.stringify(out2)}`);
  t.assert(out2 === expected2.trim(), 'output exactly equals unescaped text (unquoted)');
  t.assert(out2.includes('alice@example.com\tStatus: OK'), 'second output contains tab-decoded status');
  t.assert(!(await t.errorText()), 'no error after second run');
}
