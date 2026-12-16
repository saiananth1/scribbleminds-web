export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.assert(/Fraction/i.test(h), `heading mentions Fraction: "${h.trim()}"`);
  t.note(`heading: ${h.trim()}`);

  const numCount = await t.page.locator('input[name="numerator"]').count();
  const denCount = await t.page.locator('input[name="denominator"]').count();
  t.assert(numCount > 0, `numerator input present (count=${numCount})`);
  t.assert(denCount > 0, `denominator input present (count=${denCount})`);

  const btnCount = await t.page.getByRole('button', { name: /Simplify Fraction/i }).count();
  t.assert(btnCount > 0, `Simplify Fraction button present (count=${btnCount})`);

  const getOutput = async () => {
    if (typeof t.outputText === 'function') {
      const o = await t.outputText().catch(() => '');
      if (o && o.trim()) return o;
    }
    return t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : (document.body.innerText || '');
    }).catch(() => '');
  };

  const pollFor = async (needles, timeoutMs = 20000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < timeoutMs) {
      out = await getOutput();
      if (needles.every((n) => out.includes(n))) return out;
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  // Primary custom case: 125/200 simplifies to 5/8 = 0.625000 = 62.5000%
  await t.fill('numerator', '125');
  await t.fill('denominator', '200');
  const numVal = await t.page.locator('input[name="numerator"]').first().inputValue().catch(() => '');
  const denVal = await t.page.locator('input[name="denominator"]').first().inputValue().catch(() => '');
  t.assert(String(numVal) === '125', `numerator set to custom 125 (actual=${numVal})`);
  t.assert(String(denVal) === '200', `denominator set to custom 200 (actual=${denVal})`);

  await t.clickButton(/Simplify Fraction/i);
  let out = await pollFor(['5/8', '0.625']);
  t.note(`output after 125/200: ${out.slice(0, 500)}`);
  t.assert(!out.includes('3/4'), `output is not default 36/48 placeholder (3/4): ${out.slice(0, 200)}`);
  t.assert(out.includes('5/8'), '125/200 simplifies to 5/8');
  t.assert(out.includes('0.625'), '125/200 decimal is 0.625 (0.625000 / 0.6250)');
  t.assert(out.includes('62.5'), '125/200 percentage is 62.5%');

  // Second custom case proves reactivity, not default 36/48 placeholder: 14/35 -> 2/5 = 0.4 = 40%
  await t.fill('numerator', '14');
  await t.fill('denominator', '35');
  await t.clickButton(/Simplify Fraction/i);
  out = await pollFor(['2/5', '0.4']);
  t.note(`output after 14/35: ${out.slice(0, 500)}`);
  t.assert(!out.includes('5/8'), 'second output replaced first custom result (no stale 5/8)');
  t.assert(out.includes('2/5'), '14/35 simplifies to 2/5');
  t.assert(/0\.400000|0\.4000/.test(out), '14/35 decimal is 0.400000');
  t.assert(out.includes('40'), '14/35 percentage contains 40% (40.0000%)');

  let err = '';
  try { err = await t.errorText(); } catch {}
  if (!err) {
    err = await t.page.evaluate(() => {
      const e = document.querySelector('#tool-form-error, [data-wb-error], [role="alert"]');
      return e && e.offsetParent !== null ? (e.textContent || '').trim() : '';
    }).catch(() => '');
  }
  t.assert(!err, `no tool error displayed (error="${err}")`);
}
