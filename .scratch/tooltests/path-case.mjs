export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/path case/i.test(h), `heading mentions Path Case: "${h}"`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `textarea[name=input] present (count=${textareaCount})`);

  // Primary action button from registry: action = 'Path Case'
  let btnCount = 0;
  try { btnCount = await t.page.getByRole('button', { name: /path case/i }).count(); } catch {}
  t.note(`Path Case button count: ${btnCount}`);
  t.assert(btnCount > 0, `primary "Path Case" button present (count=${btnCount})`);

  const getOutput = async () => {
    const pre = t.page.locator('[data-wb-output] pre').first();
    if (await pre.count()) {
      const txt = await pre.innerText().catch(() => '');
      if (txt && txt.trim()) return txt;
    }
    // Fallback to harness outputText + raw locator text
    const viaHarness = typeof t.outputText === 'function' ? await t.outputText().catch(() => '') : '';
    if (viaHarness && viaHarness.trim()) return viaHarness;
    return (await t.page.locator('[data-wb-output]').first().innerText().catch(() => '')) || '';
  };

  const waitForEquals = async (expected, ms = 15000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (out.trim() === expected) return out;
      // Also tolerate output containing exactly the expected token on its own line
      if (out.split(/\r?\n/).map((s) => s.trim()).includes(expected)) return expected;
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  const clickPrimary = async () => {
    if (btnCount > 0) {
      try { await t.clickButton(/path case/i); } catch (e) { t.note(`clickButton(Path Case) failed, tool may be live: ${e.message}`); }
    }
    await t.page.waitForTimeout(300);
  };

  // 1) PRIMARY custom use case: realistic title -> path segments
  // toWords: split on whitespace/_/-/., words lowercased, joined with '/'
  const custom1 = 'Quarterly Sales Report Final';
  const expected1 = 'quarterly/sales/report/final';
  await t.fill('input', custom1);
  await clickPrimary();
  let out1 = await waitForEquals(expected1, 15000);
  t.note(`output1: ${JSON.stringify(out1)}`);
  t.assert(out1.trim() === expected1, `custom1: "${custom1}" -> ${expected1} (got "${out1.trim()}")`);
  t.assert((out1 || '').includes(expected1), 'output contains expected path-case value for custom1');

  // 2) CamelCase + underscore + hyphen splitting (realistic identifier)
  const custom2 = 'userProfileSettings-page_controller';
  const expected2 = 'user/profile/settings/page/controller';
  await t.fill('input', custom2);
  await clickPrimary();
  let out2 = await waitForEquals(expected2, 15000);
  t.note(`output2: ${JSON.stringify(out2)}`);
  t.assert(out2.trim() === expected2, `custom2: "${custom2}" -> ${expected2} (got "${out2.trim()}")`);

  // 3) Ensure no stale output: a different single phrase must replace previous result
  const custom3 = 'Hello Brave New World';
  const expected3 = 'hello/brave/new/world';
  await t.fill('input', custom3);
  await clickPrimary();
  let out3 = await waitForEquals(expected3, 15000);
  t.note(`output3: ${JSON.stringify(out3)}`);
  t.assert(out3.trim() === expected3, `custom3: "${custom3}" -> ${expected3} (got "${out3.trim()}")`);
  t.assert(!(out3 || '').includes('user/profile'), 'output refreshed from custom3 input (no stale custom2 output)');

  const err = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);
}
