export default async function run(t) {
  await t.goto();

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/Trim Whitespace/i.test(heading || ''), `heading is Trim Whitespace (got: ${heading})`);

  // Verify workbench controls loaded
  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount >= 1, `at least one textarea input present (count=${textareaCount})`);
  const selectCount = await t.page.locator('select[name="mode"]').count();
  t.assert(selectCount >= 1, `mode select present (count=${selectCount})`);
  const buttonCount = await t.page.getByRole('button', { name: /Trim Whitespace/i }).count();
  t.assert(buttonCount >= 1, `primary Trim Whitespace button present (count=${buttonCount})`);

  async function pollOutput(predicate, timeoutMs = 20000) {
    let output = '';
    let lastError = '';
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      output = await t.page.evaluate(() => {
        const out = document.querySelector('[data-wb-output]');
        return out ? (out.textContent || '').trim() : '';
      }).catch(() => '');
      lastError = await t.errorText().catch(() => '');
      if (lastError) break;
      if (predicate(output)) break;
      await t.page.waitForTimeout(400);
    }
    return { output, lastError };
  }

  // ---- Phase 1: default "lines" mode, realistic messy multi-line text ----
  // Each line has leading spaces/tabs and trailing spaces/tabs; middle blank-ish line is spaces only.
  const customInput = '   Quarterly report — Q4 highlights   \n\t  Revenue grew 12% year over year \t \n        \n  Action items: follow up with finance  ';
  const expectedLines = 'Quarterly report — Q4 highlights\nRevenue grew 12% year over year\n\nAction items: follow up with finance';

  await t.fill('input', customInput);
  const filledValue = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filledValue.includes('Quarterly report'), 'custom messy text entered into textarea (name=input)');
  t.note(`custom input length=${filledValue.length}`);
  t.assert(filledValue.startsWith('   Quarterly'), 'custom input retained leading spaces before run (proves we trimmed, not sample)');

  await t.clickButton(/Trim Whitespace/i);

  const first = await pollOutput((o) => o.includes('Quarterly report — Q4 highlights'));
  t.note(`phase1 output: ${JSON.stringify(first.output)}`);
  if (first.lastError) t.note(`phase1 errorText: ${first.lastError}`);

  t.assert(!first.lastError, `no tool error after phase1 run (error=${first.lastError || 'none'})`);
  t.assert(first.output.length > 0, 'phase1 output is non-empty');
  t.assert(first.output.includes('Quarterly report — Q4 highlights'), 'phase1 output contains trimmed first line');
  t.assert(first.output === expectedLines, `phase1 output exactly equals expected per-line trimmed text (got: ${JSON.stringify(first.output)})`);
  t.assert(!/^[ \t]+|^[ \t]|\n[ \t]/m.test(first.output), 'phase1 output has no leading whitespace on any line');
  t.assert(!/[ \t]+\n/.test(first.output) && !/[ \t]$/.test(first.output), 'phase1 output has no trailing whitespace');
  t.assert(first.output.includes('\n\nAction items:'), 'phase1 blank-ish line became empty line, structure preserved');

  // ---- Phase 2: "both" mode collapses internal space/tab runs and trims overall ----
  let modeSet = false;
  try {
    await t.fill('mode', 'both');
    const modeVal = await t.page.locator('select[name="mode"]').first().inputValue().catch(() => '');
    modeSet = modeVal === 'both';
    t.note(`mode select value after set: ${modeVal}`);
  } catch (e) {
    t.note(`mode set failed: ${String(e).slice(0, 200)}`);
  }
  t.assert(modeSet, 'mode select can be set to both');

  if (modeSet) {
    const custom2 = '   Hello    brave\t new     world   ';
    const expectedBoth = 'Hello brave new world';
    await t.fill('input', custom2);
    await t.clickButton(/Trim Whitespace/i);
    const second = await pollOutput((o) => o.includes('Hello brave new world'));
    t.note(`phase2 output: ${JSON.stringify(second.output)}`);
    if (second.lastError) t.note(`phase2 errorText: ${second.lastError}`);
    t.assert(!second.lastError, `no tool error after phase2 run (error=${second.lastError || 'none'})`);
    t.assert(second.output === expectedBoth, `phase2 (both) output exactly equals "${expectedBoth}" (got: ${JSON.stringify(second.output)})`);
    t.assert(!/  /.test(second.output) && !/\t/.test(second.output), 'phase2 output contains no double spaces or tabs');
  }
}
