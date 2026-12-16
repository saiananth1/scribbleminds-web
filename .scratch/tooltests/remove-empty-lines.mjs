export default async function run(t) {
  await t.goto();

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/Remove Empty/i.test(h), `heading mentions Remove Empty (got: ${h.trim()})`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, 'Input lines textarea (name=input) present');

  const btnCount = await t.page.getByRole('button', { name: /Remove Blank Lines/i }).count();
  t.assert(btnCount > 0, 'Remove Blank Lines primary button present');

  // Realistic customer input: meeting notes with blank lines, spaces-only
  // and tab-only lines interleaved.
  const customLinesIn = [
    'Quarterly meeting notes',
    '',
    'Action: Alice to ship the invoice export',
    '   ',
    '\t',
    'Budget approved for Q3 marketing tests',
    '',
    '',
    'Follow-up call scheduled for Tuesday',
    '   ',
    'Owner: Priya',
    '',
  ];
  const custom = customLinesIn.join('\n');
  const expectedLines = [
    'Quarterly meeting notes',
    'Action: Alice to ship the invoice export',
    'Budget approved for Q3 marketing tests',
    'Follow-up call scheduled for Tuesday',
    'Owner: Priya',
  ];
  const expected = expectedLines.join('\n');

  await t.fill('input', custom);

  const inputVal = await t.page
    .locator('textarea[name="input"]')
    .first()
    .inputValue()
    .catch(() => '');
  t.assert(
    inputVal.includes('Quarterly meeting notes') && inputVal.includes('\n\n'),
    'custom realistic input entered into textarea',
  );
  t.note(`input value set: ${inputVal.includes('Quarterly meeting notes')}`);

  await t.clickButton(/Remove Blank Lines/i);

  // Poll until output reflects OUR custom input (waitSettled alone would
  // match the placeholder text).
  let out = '';
  for (let i = 0; i < 40; i++) {
    out = await t.outputText();
    if (out.includes('Quarterly meeting notes') && out.includes('Owner: Priya')) break;
    const err = await t.errorText();
    if (err) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output after run: ${JSON.stringify(out.slice(0, 600))}`);

  t.assert(out.includes('Quarterly meeting notes'), 'output contains first custom line');
  t.assert(out.includes('Action: Alice to ship the invoice export'), 'output contains custom action line');
  t.assert(out.includes('Budget approved for Q3 marketing tests'), 'output contains budget line');
  t.assert(out.includes('Follow-up call scheduled for Tuesday'), 'output contains follow-up line');
  t.assert(out.includes('Owner: Priya'), 'output contains last custom line');

  // Semantic exactness: trimmed output lines are exactly the non-empty lines, in order.
  const outLines = out.trim() === '' ? [] : out.trim().split(/\r?\n/);
  t.assert(
    JSON.stringify(outLines) === JSON.stringify(expectedLines),
    `output lines exactly equal expected non-empty lines (got: ${JSON.stringify(outLines)})`,
  );
  t.assert(!out.includes('\n\n'), 'no blank lines remain in output');
  t.assert(outLines.every((l) => l.trim() !== ''), 'no whitespace-only lines remain in output');
  t.assert(out.trim() === expected, 'output text exactly matches expected compacted text');

  // Meta line is rendered separately from the pre output.
  const meta = await t.page
    .locator('[data-wb-meta]')
    .textContent()
    .catch(() => '');
  t.note(`meta: ${(meta || '').trim()}`);
  t.assert(/Kept 5 non-empty/.test(meta || ''), `meta reports Kept 5 non-empty line(s) (got: ${(meta || '').trim()})`);

  const errAfter = await t.errorText();
  t.assert(!errAfter, `no tool error after run (got: ${errAfter || 'none'})`);

  // If a download is offered for this text tool, capture and verify it; absence is fine
  // because text output above is the primary verification path.
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${dlClicked}`);
  if (dlClicked) {
    await t.waitSettled(5000).catch(() => {});
    const saved = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(saved)}`);
    if (saved.length) {
      t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
    }
  }
}
