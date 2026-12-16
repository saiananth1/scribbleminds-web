export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = (await t.heading()) || '';
  t.note(`heading=${h}`);
  t.assert(/inflation/i.test(h), `heading is Inflation calculator: "${h.trim()}"`);
  t.assert(/purchasing power/i.test(h), `heading mentions Purchasing Power: "${h.trim()}"`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.note(`body snippet=${bodyText.slice(0, 600).replace(/\s+/g, ' ')}`);

  for (const label of ['Today amount', 'Annual inflation', 'Years']) {
    t.assert(bodyText.includes(label), `control label present: ${label}`);
  }
  const hasAmount = await t.page.locator('input[name="amount"], [name="amount"]').count();
  const hasRate = await t.page.locator('input[name="rate"], [name="rate"]').count();
  const hasYears = await t.page.locator('input[name="years"], [name="years"]').count();
  t.assert(hasAmount > 0, 'amount field present by name');
  t.assert(hasRate > 0, 'rate field present by name');
  t.assert(hasYears > 0, 'years field present by name');

  const btnCount = await t.page.getByRole('button', { name: /calculate purchasing power/i }).count();
  t.assert(btnCount > 0, 'primary Calculate Purchasing Power button present');

  // Custom realistic scenario (not Try sample, not defaults 1000/3.5/10):
  // $10,000 today, 5% annual inflation, 10 years.
  // Independent expected:
  //   factor = 1.05^10 = 1.628894626777442
  //   Cost after inflation = 10000 * factor = 16288.946... -> USD 16,288.95
  //   Real purchasing power = 10000 / factor = 6139.1325... -> USD 6,139.13
  //   Meta: USD 10,000.00 -> USD 6,139.13 today's power in 10y
  await t.fill('amount', '10000');
  await t.fill('rate', '5');
  await t.fill('years', '10');

  const vals = await t.page.evaluate(() => {
    const get = (n) => {
      const el = document.querySelector(`[name="${n}"]`);
      return el ? el.value : '(missing)';
    };
    return { amount: get('amount'), rate: get('rate'), years: get('years') };
  });
  t.note(`filled values=${JSON.stringify(vals)}`);
  t.assert(String(vals.amount) === '10000', `amount filled 10000 (got ${vals.amount})`);
  t.assert(String(vals.rate) === '5', `rate filled 5 (got ${vals.rate})`);
  t.assert(String(vals.years) === '10', `years filled 10 (got ${vals.years})`);

  // Run the way a customer would
  await t.clickButton(/Calculate Purchasing Power/i);

  // Poll until output reflects OUR custom input (liveRun may show default first)
  let out = '';
  let foundFuture = false;
  let foundPP = false;
  for (let i = 0; i < 30; i++) {
    await t.page.waitForTimeout(500);
    out = await t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      const meta = document.querySelector('[data-wb-meta]');
      return `META:${meta ? meta.textContent || '' : ''}\nOUTPUT:${o ? o.textContent || '' : ''}\nBODY:${document.body.innerText || ''}`;
    });
    foundFuture = out.includes('16,288.95');
    foundPP = out.includes('6,139.13');
    if (foundFuture && foundPP) break;
    // also try t.waitSettled once? continue polling
  }
  t.note(`poll foundFuture=${foundFuture} foundPP=${foundPP} result=${out.slice(0, 900).replace(/\s+/g, ' ')}`);

  const settled = await t.waitSettled(10000);
  t.note(`settled=${settled && settled.kind} outputHead=${((settled && settled.output) || '').slice(0, 300)}`);

  t.assert(foundFuture, 'cost after inflation contains expected 16,288.95 (10000*1.05^10)');
  t.assert(foundPP, 'real purchasing power contains expected 6,139.13 (10000/1.05^10)');
  t.assert(/Cost after inflation/i.test(out), 'output labels Cost after inflation');
  t.assert(/Real purchasing power/i.test(out), 'output labels Real purchasing power of fixed amount');
  t.assert(out.includes('10,000.00'), 'meta/output contains starting amount 10,000.00');
  t.assert(!/1,410\.60|708\.92/.test(out) || foundFuture, 'custom output not default 1000@3.5%10y placeholder');

  const errTxt = await t.errorText().catch(() => '');
  t.assert(!errTxt, `no tool error shown (got "${errTxt}")`);

  const dl = await t.saveDownloads().catch(() => []);
  t.note(`downloads=${JSON.stringify(dl || [])}`);
  // Table output is the result for this calculator; downloads not required.
  t.assert(out.length > 0, 'non-empty result text captured');
}
