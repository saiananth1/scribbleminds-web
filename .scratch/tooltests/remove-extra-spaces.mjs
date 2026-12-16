export default async function run(t) {
  await t.goto();

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/Remove Extra Spaces/i.test(heading || ''), `heading is Remove Extra Spaces (got: ${heading})`);

  // Verify workbench controls loaded
  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount >= 1, `at least one textarea input present (count=${textareaCount})`);

  const buttonCount = await t.page.getByRole('button', { name: /Remove Extra Spaces/i }).count();
  t.assert(buttonCount >= 1, `primary Remove Extra Spaces button present (count=${buttonCount})`);

  // Primary real use case: messy realistic text with extra spaces, tabs, trailing spaces, excess blank lines
  const customInput = 'Quarterly    report\t\tis     ready   for    review    \n\n\n\nPlease   send     the    final   budget     by    Friday     afternoon.    ';
  const expected = 'Quarterly report is ready for review\n\nPlease send the final budget by Friday afternoon.';

  await t.fillFirstTextarea(customInput);
  const filledValue = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filledValue.includes('Quarterly'), 'custom messy text entered into textarea');
  t.note(`custom input entered, length=${filledValue.length}`);

  await t.clickButton(/Remove Extra Spaces/i);

  // Poll until output reflects OUR custom input (not placeholder/sample)
  let output = '';
  let lastError = '';
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    }).catch(() => '');
    lastError = await t.errorText().catch(() => '');
    if (lastError) break;
    if (output.includes('Quarterly report is ready')) break;
    await t.page.waitForTimeout(400);
  }

  t.note(`output: ${JSON.stringify(output)}`);
  if (lastError) t.note(`errorText: ${lastError}`);

  t.assert(!lastError, `no tool error after running (error=${lastError || 'none'})`);
  t.assert(output.length > 0, 'output is non-empty');
  t.assert(output.includes('Quarterly report is ready for review'), 'output contains collapsed first line');
  t.assert(output === expected, `output exactly equals expected collapsed text (got: ${JSON.stringify(output)})`);
  t.assert(!/  /.test(output), 'output contains no runs of double spaces');
  t.assert(!/\n{3,}/.test(output), 'output contains no 3+ consecutive newlines');
  t.assert(!/[ \t]\n/.test(output), 'output contains no space before newline');
}
