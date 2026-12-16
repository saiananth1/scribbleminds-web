export default async function run(t) {
  await t.goto();

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/line break|social post/i.test(h), `heading mentions line break/social post: ${h}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Draft post/i.test(bodyText), 'Draft post label present');
  t.assert(/Add Safe Breaks/i.test(bodyText), 'Add Safe Breaks primary button present');

  const textareaCount = await t.page.locator('textarea[name="input"], textarea[data-wb-field]').count();
  t.assert(textareaCount > 0, `input textarea present (count=${textareaCount})`);

  // Custom realistic input with unique tokens, blank lines between paragraphs
  const custom = 'Zorblax bakery opens Saturday morning\n\nFresh sourdough at dawn on Maple Lane\n\nBring a friend for coffee';
  const spacer = '\u2800'; // Braille blank inserted on blank lines
  const expected = 'Zorblax bakery opens Saturday morning\n' + spacer + '\nFresh sourdough at dawn on Maple Lane\n' + spacer + '\nBring a friend for coffee';

  // Fill by name (as harness intends); fallback to first textarea
  try {
    await t.fill('input', custom);
  } catch (e) {
    t.note(`fill by name failed, fallback: ${e.message}`);
    await t.fillFirstTextarea(custom);
  }

  // Verify textarea actually holds custom value before running
  const filledVal = await t.page.locator('textarea[name="input"], textarea[data-wb-field]').first().inputValue().catch(() => '');
  t.assert(filledVal.includes('Zorblax bakery'), 'textarea filled with custom Zorblax input');
  t.note(`filledVal preview: ${JSON.stringify(filledVal.slice(0, 120))}`);

  // Run the way a customer would: primary action button
  await t.clickButton(/Add Safe Breaks/i);
  await t.page.waitForTimeout(500);

  // Poll until output reflects OUR custom input (avoid placeholder/sample false positives)
  let out = '';
  let found = false;
  for (let i = 0; i < 30; i++) {
    out = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-output]');
      return el ? (el.textContent || '') : '';
    }).catch(() => '');
    if (out && out.includes('Zorblax bakery opens Saturday morning') && out.includes(spacer)) { found = true; break; }
    // also surface errors early
    const err = await t.page.evaluate(() => {
      const e = document.querySelector('[data-wb-error]');
      return e && !e.hidden ? (e.textContent || '').trim() : '';
    }).catch(() => '');
    if (err) { t.note(`error during poll: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }

  t.note(`output: ${JSON.stringify(out)}`);
  t.assert(found, 'output reflects custom Zorblax input (not placeholder/sample)');
  t.assert(out.includes('Zorblax bakery opens Saturday morning'), 'output contains first custom line verbatim');
  t.assert(out.includes('Fresh sourdough at dawn on Maple Lane'), 'output contains second custom line verbatim');
  t.assert(out.includes('Bring a friend for coffee'), 'output contains third custom line verbatim');
  t.assert(out.includes(`Saturday morning\n${spacer}\nFresh`), 'blank line replaced with Braille blank spacer between para 1 and 2');
  t.assert(out.includes(`Maple Lane\n${spacer}\nBring`), 'blank line replaced with Braille blank spacer between para 2 and 3');
  t.assert((out.match(new RegExp(spacer, 'g')) || []).length === 2, 'exactly two invisible spacers inserted for two blank lines');
  t.assert(!/Line one/.test(out), 'output is not the built-in sample');

  // Trim check implicit: lines preserved in order
  const idx1 = out.indexOf('Zorblax'); const idx2 = out.indexOf('Fresh sourdough'); const idx3 = out.indexOf('Bring a friend');
  t.assert(idx1 >= 0 && idx1 < idx2 && idx2 < idx3, 'paragraph order preserved');

  const errText = await t.page.evaluate(() => {
    const e = document.querySelector('[data-wb-error], #tool-form-error');
    return e && !e.hidden ? (e.textContent || '').trim() : '';
  }).catch(() => '');
  t.assert(!errText, `no tool error shown${errText ? ': ' + errText : ''}`);

  // This tool returns text output (Copy button), not a file download; check that affordance exists
  const hasCopy = await t.page.getByRole('button', { name: /Copy output/i }).count().catch(() => 0);
  t.assert(hasCopy > 0, 'Copy output button present for formatted text');
}
