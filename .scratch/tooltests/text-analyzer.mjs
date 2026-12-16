export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/text analyzer/i.test(heading), `heading is Text Analyzer (got: ${heading})`);

  // Controls: primary textarea (name="input") and the "Text Analyzer" action button
  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `textarea[name=input] present (count=${textareaCount})`);
  const buttonCount = await t.page.getByRole('button', { name: 'Text Analyzer' }).count();
  t.assert(buttonCount > 0, `"Text Analyzer" primary button present (count=${buttonCount})`);

  // PRIMARY real use case: custom realistic paragraph, NOT the Try-sample text.
  // Hand-computed expectations for this exact input:
  //  27 words, 4 sentences, 2 paragraphs, 3 lines (incl. blank), 24 unique words,
  //  longest word "Extraordinary", top word travelers x3, energize x2, reading ~1 min.
  const custom =
    'Morning hikes energize curious travelers. Travelers pack light snacks, sturdy shoes, and a detailed map before sunrise.\n\n' +
    'Sparkling lakes reward patient hikers. Extraordinary mornings energize travelers again.';

  try {
    await t.fill('input', custom);
  } catch (e) {
    t.note(`fill by name failed (${e.message}), falling back to first textarea`);
    await t.fillFirstTextarea(custom);
  }

  const filledValue = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filledValue === custom, 'custom text actually entered in textarea');

  // Run the tool the way a customer would
  await t.clickButton('Text Analyzer');
  t.note('clicked Text Analyzer');

  async function getOut() {
    let out = '';
    try {
      if (typeof t.outputText === 'function') out = await t.outputText();
    } catch {}
    if (!out) {
      out = await t.page.evaluate(() => {
        const el = document.querySelector('[data-wb-output]');
        return el ? (el.textContent || '') : '';
      }).catch(() => '');
    }
    if (!out || !/Extraordinary/.test(out)) {
      // Fallback: visible body text (textarea *value* does not appear in innerText,
      // so "Extraordinary" here can only come from computed output, not the input)
      const body = await t.page.evaluate(() => document.body?.innerText || '').catch(() => '');
      if (/Extraordinary/.test(body)) out = `${out}\n${body}`;
    }
    return out || '';
  }

  // Poll until output reflects OUR custom input (guards against placeholder/default output)
  let out = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    out = await getOut();
    if (/Extraordinary/.test(out) && /(Words27|27\s*words)/.test(out)) break;
    const err = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
    if (err) {
      t.note(`error during poll: ${err}`);
      break;
    }
    await t.page.waitForTimeout(500);
  }
  t.note(`output snippet: ${out.slice(0, 600).replace(/\s+/g, ' ')}`);

  const errText = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.assert(!errText, `no tool error shown (errorText="${errText}")`);

  // Semantic verification against hand-computed values
  t.assert(/Extraordinary/.test(out), 'output contains longest word Extraordinary from custom input');
  // Table textContent glues labels to values: "Words27Unique words24...Sentences4Paragraphs2"
  // (meta line is rendered outside [data-wb-output]), so accept glued or spaced forms.
  t.assert(/(Words27|27\s*words)/.test(out), 'output reports 27 words');
  t.assert(/(Sentences4|4\s*sentence)/.test(out), 'output reports 4 sentences');
  t.assert(/(Paragraphs2|2\s*paragraph)/.test(out), 'output reports 2 paragraphs');
  t.assert(/travelers\D{0,12}3×/i.test(out), 'output reports top word travelers 3x');
  t.assert(String(custom.length) && out.includes(String(custom.length)), `output reports character count incl spaces (${custom.length})`);
  t.assert(/Unique words\D{0,4}24(?![0-9])/i.test(out), 'output reports 24 unique words');
  t.assert(/6\.7\s*chars/.test(out), 'output reports average word length 6.7 chars (181/27)');
}
