export default async function run(t) {
  await t.goto();

  const headingText = (await t.heading()) || '';
  t.note(`heading: ${headingText}`);
  t.assert(/exponent/i.test(headingText), `heading mentions Exponent (got: ${headingText.trim()})`);

  // Controls present
  const baseCount = await t.page.locator('input[name="base"]').count();
  const expCount = await t.page.locator('input[name="exponent"]').count();
  t.assert(baseCount > 0, 'Base input present');
  t.assert(expCount > 0, 'Exponent input present');

  const runBtnCount = await t.page.getByRole('button', { name: 'Compute Power' }).count();
  t.assert(runBtnCount > 0, 'Compute Power primary button present');

  // Custom realistic case: 3^7 = 2187 (default is 2^10 = 1024, so 2187 is distinctive)
  await t.fill('base', '3');
  await t.fill('exponent', '7');

  const baseValAfterFill = await t.page.locator('input[name="base"]').first().inputValue().catch(() => '');
  const expValAfterFill = await t.page.locator('input[name="exponent"]').first().inputValue().catch(() => '');
  t.note(`filled base=${baseValAfterFill} exponent=${expValAfterFill}`);
  t.assert(baseValAfterFill === '3', `base field holds custom 3 (got ${baseValAfterFill})`);
  t.assert(expValAfterFill === '7', `exponent field holds custom 7 (got ${expValAfterFill})`);

  // Run the way a customer would
  await t.clickButton('Compute Power');

  // Poll until output reflects OUR custom input (avoid placeholder/default 1024 false positive)
  let combined = '';
  let lastOutput = '';
  for (let i = 0; i < 60; i++) {
    const data = await t.page.evaluate(() => {
      const meta = document.querySelector('[data-wb-meta]');
      const out = document.querySelector('[data-wb-output]');
      return {
        meta: meta ? (meta.textContent || '').trim() : '',
        output: out ? (out.textContent || '').trim() : '',
      };
    }).catch(() => ({ meta: '', output: '' }));
    lastOutput = data.output;
    combined = `${data.meta} | ${data.output}`;
    if (combined.includes('2187') || combined.includes('2,187')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`combined output after poll: ${combined.slice(0, 500)}`);

  t.assert(
    combined.includes('2187') || combined.includes('2,187'),
    `output contains correct 3^7 = 2187 (got: ${combined.slice(0, 300)})`
  );
  t.assert(
    combined.includes('3^7') || combined.includes('3^7'.replace('^', '^')),
    `meta shows expression 3^7 (got: ${combined.slice(0, 300)})`
  );
  // Ensure we did not just see the default placeholder/sample result
  t.assert(!combined.includes('2^10'), `output is not the default 2^10 result (got: ${combined.slice(0, 200)})`);

  // No visible error
  let errText = '';
  try {
    if (typeof t.errorText === 'function') errText = await t.errorText();
  } catch {}
  t.note(`errorText: ${errText || '(none)'}`);
  t.assert(!errText, `no tool error shown (got: ${errText})`);
}
