export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/smart curly quotes/i.test(heading), `heading is Smart Curly Quotes (got: ${heading.trim()})`);

  // Controls present: input textarea, Direction select, primary action button
  const hasTextarea = (await t.page.locator('textarea[name="input"]').count()) > 0;
  const hasSelect = (await t.page.locator('select[name="mode"]').count()) > 0;
  const hasButton = (await t.page.getByRole('button', { name: /Convert Quotes/i }).count()) > 0;
  t.assert(hasTextarea, 'input textarea (name=input) present');
  t.assert(hasSelect, 'mode select (name=mode) present');
  t.assert(hasButton, 'Convert Quotes primary button present');

  const custom = `"Don't stop," she said. 'Keep going' until "the end".`;
  const expectedCurly = `“Don’t stop,” she said. ‘Keep going’ until “the end”.`;

  async function pollOutput(predicate, timeoutMs = 15000) {
    const started = Date.now();
    let last = '';
    while (Date.now() - started < timeoutMs) {
      last = await t.outputText();
      if (predicate(last)) return last;
      await t.page.waitForTimeout(300);
    }
    return last;
  }

  // --- Direction 1: Straight -> Curly (default) with custom realistic input ---
  await t.fill('input', custom);
  await t.fillFirstTextarea(custom).catch(() => {});
  // ensure curly mode
  try { await t.fill('mode', 'curly'); } catch (e) { t.note(`mode=curly set skipped: ${e.message}`); }

  await t.clickButton(/Convert Quotes/i);

  const out1 = await pollOutput((s) => s.includes('Don’t') || s.includes('“Don'), 15000);
  t.note(`curly output: ${JSON.stringify(out1)}`);
  t.assert(out1.includes(expectedCurly), `curly output equals expected transformed text (got: ${out1})`);
  t.assert(out1.includes('‘Keep going’'), 'single-quoted phrase became curly single quotes');
  t.assert(!out1.includes('"'), 'no straight double quotes remain in curly output');
  const err1 = await t.errorText();
  t.assert(!err1, `no error after curly conversion (err: ${err1})`);

  // --- Direction 2: Curly -> Straight ---
  await t.fill('input', expectedCurly);
  try { await t.fill('mode', 'straight'); } catch (e) { t.note(`mode=straight set failed: ${e.message}`); }
  await t.clickButton(/Convert Quotes/i);

  const out2 = await pollOutput((s) => s.includes(`"Don't stop,"`) || s.includes(`'Keep going'`), 15000);
  t.note(`straight output: ${JSON.stringify(out2)}`);
  t.assert(out2.includes(custom), `straight output equals original straight-quoted text (got: ${out2})`);
  t.assert(!/[“”‘’]/.test(out2), 'no curly quotes remain in straight output');
  const err2 = await t.errorText();
  t.assert(!err2, `no error after straight conversion (err: ${err2})`);
}
