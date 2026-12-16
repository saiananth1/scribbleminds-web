export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/rule of 72/i.test(heading), `heading mentions Rule of 72 (got: "${heading.trim()}")`);

  // Controls present as a customer would see them
  const rateCount = await t.page.locator('input[name="rate"]').count();
  t.assert(rateCount > 0, 'rate input (name="rate") present');
  const labelText = await t.page.evaluate(() => {
    const el = document.querySelector('label[for="wb-rule-of-72-rate"]');
    return el ? (el.textContent || '').trim() : '';
  });
  t.assert(/annual return rate/i.test(labelText), `label "Annual return rate (%)" present (got: "${labelText}")`);
  const runBtnCount = await t.page.getByRole('button', { name: /calculate doubling time/i }).count();
  t.assert(runBtnCount > 0, '"Calculate Doubling Time" button present');
  const sampleCount = await t.page.getByRole('button', { name: /try sample/i }).count();
  t.assert(sampleCount > 0, '"Try sample" button present');

  async function bodyText() {
    return t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  }
  async function pollFor(needle, timeoutMs = 15000) {
    const start = Date.now();
    let last = '';
    while (Date.now() - start < timeoutMs) {
      last = await bodyText();
      if (last.includes(needle)) return last;
      await t.page.waitForTimeout(400);
    }
    return last;
  }

  // ---- Primary custom case: 6% annual return ----
  // Rule of 72: 72/6 = 12.00 years. Exact: log(2)/log(1.06) = 11.8956 -> 11.90
  // Default is 8% -> 9.00, so 12.00/11.90 can only come from our custom input.
  await t.fill('rate', '6');
  const valAfterFill = await t.page.locator('input[name="rate"]').first().inputValue().catch(() => '');
  t.assert(valAfterFill === '6', `rate field filled with custom value 6 (got "${valAfterFill}")`);
  await t.clickButton(/calculate doubling time/i);

  let text = await pollFor('12.00', 15000);
  t.note(`after 6%: text snippet around 12.00 present=${text.includes('12.00')}`);
  t.assert(text.includes('12.00'), 'output for 6% shows Rule-of-72 result 12.00 years');
  t.assert(text.includes('11.90'), 'output for 6% shows exact log result 11.90 years');
  t.assert(!/enter input or click try sample/i.test(text.match(/data-wb-output[\s\S]{0,200}/)?.[0] || '') || text.includes('12.00'), 'output is not just the placeholder');
  // Meta line, if rendered in body text
  t.note(`body contains "at 6%": ${text.includes('at 6%')}`);

  const err = await t.errorText();
  t.assert(!err, `no tool error shown (got: "${err || ''}")`);

  // ---- Second custom case to prove it recalculates: 9% ----
  // 72/9 = 8.00 years. Exact: log(2)/log(1.09) = 8.0432 -> 8.04
  await t.fill('rate', '9');
  await t.clickButton(/calculate doubling time/i);
  text = await pollFor('8.04', 15000);
  t.assert(text.includes('8.00'), 'output for 9% shows Rule-of-72 result 8.00 years');
  t.assert(text.includes('8.04'), 'output for 9% shows exact log result 8.04 years');

  const out = await t.outputText();
  t.assert(out.length > 0 && /8\.00|8\.04/.test(out), `data-wb-output reflects custom 9% input (got: "${out.slice(0, 300).replace(/\s+/g, ' ')}")`);
}
