export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = (await t.heading()) || '';
  t.note(`heading=${h}`);
  t.assert(/savings goal/i.test(h), `heading is Savings Goal Timeline Calculator: "${h.trim()}"`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.note(`body snippet=${bodyText.slice(0, 700).replace(/\s+/g, ' ')}`);

  for (const label of ['Target goal ($)', 'Already saved ($)', 'Monthly savings ($)', 'Annual APY (%)']) {
    t.assert(bodyText.includes(label), `control label present: ${label}`);
  }
  for (const name of ['goal', 'saved', 'monthly', 'rate']) {
    const count = await t.page.locator(`input[name="${name}"], [name="${name}"]`).count();
    t.assert(count > 0, `field present by name: ${name}`);
  }
  const btnCount = await t.page.getByRole('button', { name: /calculate timeline/i }).count();
  t.assert(btnCount > 0, 'primary Calculate Timeline button present');

  // Custom realistic scenario (NOT defaults 25000/5000/500/4% and NOT Try sample):
  // Goal $12,000, already saved $2,000, monthly $400, APY 6%.
  // Independent expectation (replicating documented monthly loop):
  //   mr = 0.06/12 = 0.005; bal starts 2000; while bal < 12000: bal = bal*1.005 + 400
  //   -> reaches goal in 24 months, Remaining = 12000-2000 = 10000,
  //      Years = 24/12 = 2.00, meta: "24 month(s) (2.0 years) to reach USD 12,000.00"
  // Defaults would instead give 37 months / USD 20,000.00 remaining, so these
  // assertions cannot false-positive on the placeholder/default output.
  await t.fill('goal', '12000');
  await t.fill('saved', '2000');
  await t.fill('monthly', '400');
  await t.fill('rate', '6');

  const vals = await t.page.evaluate(() => {
    const get = (n) => {
      const el = document.querySelector(`[name="${n}"]`);
      return el ? el.value : '(missing)';
    };
    return { goal: get('goal'), saved: get('saved'), monthly: get('monthly'), rate: get('rate') };
  });
  t.note(`filled values=${JSON.stringify(vals)}`);
  t.assert(String(vals.goal) === '12000', `goal filled 12000 (got ${vals.goal})`);
  t.assert(String(vals.saved) === '2000', `saved filled 2000 (got ${vals.saved})`);
  t.assert(String(vals.monthly) === '400', `monthly filled 400 (got ${vals.monthly})`);
  t.assert(String(vals.rate) === '6', `rate filled 6 (got ${vals.rate})`);

  // Run the way a customer would
  await t.clickButton(/calculate timeline/i);

  // Poll until output reflects OUR custom input (waitSettled alone can
  // false-positive on default output already present on load).
  let out = '';
  let customSeen = false;
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    out = await t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      const meta = document.querySelector('[data-wb-meta]');
      return `META:${meta ? meta.textContent || '' : ''}\nOUTPUT:${o ? o.textContent || '' : ''}\nBODY:${document.body.innerText || ''}`;
    }).catch(() => '');
    if (out.includes('10,000.00') && out.includes('12,000.00')) { customSeen = true; break; }
    const errEarly = await t.errorText().catch(() => '');
    if (errEarly) { t.note(`error during poll: ${errEarly}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`customSeen=${customSeen} result=${out.slice(0, 900).replace(/\s+/g, ' ')}`);

  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'unknown' }));
  t.note(`settled=${settled && settled.kind}`);

  t.assert(customSeen, 'polling saw output reflecting custom input (USD 10,000.00 remaining for USD 12,000.00 goal)');
  t.assert(out.includes('10,000.00'), 'remaining target contains expected 10,000.00');
  t.assert(out.includes('12,000.00'), 'meta/output contains expected goal 12,000.00');
  t.assert(/24 month/i.test(out), 'output contains expected 24 months');
  t.assert(out.includes('2.00'), 'years needed contains expected 2.00');
  t.assert(/remaining target/i.test(out), 'output labels Remaining Target');
  t.assert(/months needed/i.test(out), 'output labels Months Needed');
  // Ensure we are NOT showing the default calculation
  t.assert(!out.includes('USD 25,000.00') || out.includes('12,000.00'), 'not stuck on default USD 25,000.00 goal (or custom goal also present)');
  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);

  const dl = await t.saveDownloads().catch(() => []);
  t.note(`downloads=${JSON.stringify(dl || [])}`);
}
