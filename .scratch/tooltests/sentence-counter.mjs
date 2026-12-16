export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.assert(/Sentence Counter/i.test(heading), `heading is Sentence Counter (got: ${heading.trim()})`);

  // Controls present: a textarea input and a primary action button.
  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount >= 1, `textarea present (count=${textareaCount})`);

  const primaryBtn = t.page.getByRole('button', { name: /Sentence Counter/i }).first();
  const primaryCount = await primaryBtn.count();
  t.assert(primaryCount >= 1, `primary action button "Sentence Counter" present (count=${primaryCount})`);
  if (primaryCount === 0) {
    const buttons = await t.page.evaluate(() =>
      [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).slice(0, 20),
    );
    t.note(`buttons on page: ${JSON.stringify(buttons)}`);
  }

  // PRIMARY real use case with OWN realistic input (not Try sample).
  // Sentence 1: 7 words, Sentence 2: 6 words, Sentence 3: 4 words, Sentence 4: 5 words.
  // Total 22 words / 4 sentences -> Avg. words/sentence = round(22/4) = 6.
  // This is deliberately distinct from the built-in sample (2 sentences).
  const custom =
    'Our editor checked the draft before lunch. Did the reviewer approve every paragraph? Yes, she signed it! Send the final copy tonight.';
  await t.fillFirstTextarea(custom);
  const filledVal = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filledVal.includes('final copy tonight'), `custom text filled into textarea (got: ${filledVal.slice(0, 80)})`);

  // Run the tool the way a customer would.
  await t.clickButton(/Sentence Counter/i);

  // Poll until output reflects OUR custom input (avoid placeholder/sample false-positive).
  // Distinctive expected result for our input: Sentences = 4, Avg = 6 (sample would be 2).
  // The rows render inside [data-wb-output]; the "4 sentence(s)" meta may render elsewhere,
  // so poll the output rows and record any body-level meta as a note.
  const getOutput = () =>
    t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-output]');
      if (el) return (el.innerText || el.textContent || '').trim();
      return '';
    }).catch(() => '');

  let output = '';
  let errorText = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    output = await getOutput();
    errorText = await t.errorText().catch(() => '');
    if (/Sentences[\s\t]*4\b/.test(output) && /Avg\.?\s*words\s*\/\s*sentence[\s\t]*6\b/i.test(output)) break;
    if (errorText) break;
    await t.page.waitForTimeout(500);
  }

  const bodyMeta = await t.page.evaluate(() => {
    const m = (document.body.innerText || '').match(/\d+\s+sentence\(s\)/i);
    return m ? m[0] : '';
  }).catch(() => '');

  t.note(`output after run: ${output.slice(0, 300).replace(/\s+/g, ' ')}`);
  t.note(`body meta sentence text: ${bodyMeta || '(not found in body text)'}`);
  if (errorText) t.note(`error text: ${errorText}`);

  t.assert(!errorText, `no tool error after run${errorText ? `: ${errorText}` : ''}`);
  t.assert(output.length > 0, 'output region non-empty after run');
  t.assert(/Sentences[\s\t]*4\b/.test(output), 'output reports Sentences = 4 for custom 4-sentence input');
  t.assert(/Sentences/i.test(output), 'output contains Sentences metric row');
  // Rows render as table cells; innerText typically uses tabs/newlines between cells.
  t.assert(/Sentences[\s\t]*4\b/.test(output) || /4\s+sentence/i.test(output), 'Sentences count is 4');
  t.assert(/Avg\.?\s*words\s*\/\s*sentence/i.test(output), 'output contains Avg. words / sentence metric');
  t.assert(/Avg\.?\s*words\s*\/\s*sentence[\s\t]*6\b/i.test(output), 'Avg. words / sentence is 6 (22 words / 4 sentences, rounded)');
  t.assert(!/2\s+sentence\(s\)/i.test(output), 'output is not the 2-sentence sample/placeholder result');

  // Optional download capture if the workbench offers one; not required for this text tool.
  const downloaded = await t.clickDownloadLink().catch(() => false);
  if (downloaded) {
    const saved = await t.saveDownloads();
    t.note(`downloads captured: ${JSON.stringify(saved)}`);
    if (saved.length) {
      t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty when offered');
    }
  } else {
    t.note('no download link offered (text-output tool); verified via output text');
  }
}
