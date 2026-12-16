export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/SQL IN Clause Generator/i.test(heading), `heading is SQL IN Clause Generator (got: ${heading.slice(0, 80)})`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount >= 1, `input textarea present (count=${textareaCount})`);

  const quoteCount = await t.page.locator('input[name="quote"][type="checkbox"]').count();
  t.assert(quoteCount >= 1, `quote checkbox present (count=${quoteCount})`);
  const quoteInitiallyChecked = await t.page.locator('input[name="quote"]').first().isChecked().catch(() => false);
  t.note(`quote initially checked: ${quoteInitiallyChecked}`);
  t.assert(quoteInitiallyChecked === true, 'quote checkbox initially checked (default)');

  const btnCount = await t.page.getByRole('button', { name: /SQL IN Clause Generator/i }).count();
  t.assert(btnCount >= 1, `primary SQL IN Clause Generator button present (count=${btnCount})`);

  const getOutput = async () => {
    return t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-output]');
      if (!el) return '';
      // textContent preserves exact quoting/escaping; innerText is fallback
      return (el.textContent || el.innerText || '').trim();
    }).catch(() => '');
  };

  const waitForOutput = async (needle, ms = 20000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (out.includes(needle)) return out;
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  // 1) PRIMARY custom use case (NOT sample apple/banana/cherry):
  // Mix of product SKUs (strings -> quoted), a name with apostrophe (must escape to ''),
  // and comma-separated numeric IDs on one line (must stay unquoted despite quote checkbox).
  const customInput = "SKU-8841-PRO\nO'Brien-Customer\n4519, 8820";
  const expectedQuoted = "IN ('SKU-8841-PRO', 'O''Brien-Customer', 4519, 8820)";
  await t.fill('input', customInput);
  const filledVal = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filledVal.includes('SKU-8841-PRO') && filledVal.includes("O'Brien-Customer") && filledVal.includes('4519'), 'textarea holds my custom input (SKU + apostrophe name + numeric ids)');
  t.note(`filled input: ${filledVal.replace(/\n/g, ' | ')}`);

  // Ensure quote is checked as a customer leaving the default would
  const quoteBox = t.page.locator('input[name="quote"]').first();
  if (!(await quoteBox.isChecked().catch(() => false))) await quoteBox.check();

  await t.clickButton(/SQL IN Clause Generator/i);
  let out1 = await waitForOutput("SKU-8841-PRO", 20000);
  t.note(`quoted output: ${out1.replace(/\s+/g, ' ').slice(0, 300)}`);
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after quoted run${err1 ? `: ${err1}` : ''}`);
  t.assert(out1.length > 0, 'quoted output non-empty');
  t.assert(out1.includes(expectedQuoted), `quoted output exactly contains: ${expectedQuoted} (got: ${out1.replace(/\s+/g, ' ').slice(0, 200)})`);
  t.assert(out1.includes("'SKU-8841-PRO'"), "string SKU is single-quoted");
  t.assert(out1.includes("'O''Brien-Customer'"), "apostrophe escaped as doubled '' in O''Brien-Customer");
  t.assert(out1.includes('4519') && out1.includes('8820') && !out1.includes("'4519'") && !out1.includes("'8820'"), 'numeric ids 4519/8820 stay unquoted despite quote checkbox');
  t.assert(/IN\s*\(/.test(out1), 'output is an IN (...) clause');

  // 2) Unquoted mode: uncheck quote, rerun same input -> nothing quoted/escaped
  await quoteBox.uncheck();
  const nowChecked = await quoteBox.isChecked().catch(() => null);
  t.assert(nowChecked === false, 'quote checkbox unchecked for second run');
  await t.clickButton(/SQL IN Clause Generator/i);
  const expectedUnquoted = "IN (SKU-8841-PRO, O'Brien-Customer, 4519, 8820)";
  let out2 = await waitForOutput("IN (SKU-8841-PRO", 20000);
  t.note(`unquoted output: ${out2.replace(/\s+/g, ' ').slice(0, 300)}`);
  t.assert(out2.includes(expectedUnquoted), `unquoted output exactly contains: ${expectedUnquoted} (got: ${out2.replace(/\s+/g, ' ').slice(0, 200)})`);
  t.assert(!out2.includes("'SKU-8841-PRO'"), 'unquoted: SKU has no surrounding quotes');
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after unquoted run${err2 ? `: ${err2}` : ''}`);
}
