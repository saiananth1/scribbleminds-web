export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = (await t.heading()) || '';
  t.note(`heading=${h}`);
  t.assert(/compound interest/i.test(h), `heading is Compound Interest Calculator: "${h.trim()}"`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.note(`body snippet=${bodyText.slice(0, 600).replace(/\s+/g, ' ')}`);

  // Verify the expected controls are present
  for (const label of ['Initial principal', 'Annual interest rate', 'Monthly contribution', 'Compounding']) {
    t.assert(bodyText.includes(label), `control label present: ${label}`);
  }
  const hasPrincipal = await t.page.locator('input[name="principal"], [name="principal"]').count();
  const hasRate = await t.page.locator('input[name="rate"], [name="rate"]').count();
  const hasYears = await t.page.locator('input[name="years"], [name="years"]').count();
  const hasMonthly = await t.page.locator('input[name="monthly"], [name="monthly"]').count();
  const hasFreq = await t.page.locator('select[name="frequency"], [name="frequency"]').count();
  t.assert(hasPrincipal > 0, 'principal field present by name');
  t.assert(hasRate > 0, 'rate field present by name');
  t.assert(hasYears > 0, 'years field present by name');
  t.assert(hasMonthly > 0, 'monthly field present by name');
  t.assert(hasFreq > 0, 'frequency select present by name');

  const projectBtnCount = await t.page.getByRole('button', { name: /project growth/i }).count();
  t.assert(projectBtnCount > 0, 'primary Project Growth button present');

  // Custom realistic scenario (not just Try sample):
  // $5,000 principal, 6% annual, 5 years, $200/month, monthly compounding.
  // Independent closed-form (deposit at start of month, then monthly interest):
  //   i=0.005, n=60
  //   FV = 5000*(1.005)^60 + 200*(((1.005)^60-1)/0.005)*1.005 = 20768.03
  //   Contributions = 5000 + 200*60 = 17000.00
  //   Interest = 3768.03
  await t.fill('principal', '5000');
  await t.fill('rate', '6');
  await t.fill('years', '5');
  await t.fill('monthly', '200');
  try { await t.fill('frequency', '12'); } catch (e) { t.note(`freq fill note: ${e.message}`); }

  // Verify filled values stuck
  const vals = await t.page.evaluate(() => {
    const get = (n) => {
      const el = document.querySelector(`[name="${n}"]`);
      return el ? el.value : '(missing)';
    };
    return { principal: get('principal'), rate: get('rate'), years: get('years'), monthly: get('monthly'), frequency: get('frequency') };
  });
  t.note(`filled values=${JSON.stringify(vals)}`);
  t.assert(String(vals.principal) === '5000', `principal filled 5000 (got ${vals.principal})`);
  t.assert(String(vals.rate) === '6', `rate filled 6 (got ${vals.rate})`);
  t.assert(String(vals.years) === '5', `years filled 5 (got ${vals.years})`);
  t.assert(String(vals.monthly) === '200', `monthly filled 200 (got ${vals.monthly})`);

  // Run the way a customer would: click primary action
  await t.clickButton(/Project Growth/i);
  const settled = await t.waitSettled(30000);
  t.note(`settled=${settled && settled.kind} outputHead=${(settled && settled.output || '').slice(0, 300)}`);
  t.assert(settled && settled.kind === 'output', `tool produced output (kind=${settled && settled.kind})`);

  // Give a brief moment for table render after live-run debounce
  await t.page.waitForTimeout(800);

  const out = await t.page.evaluate(() => {
    const o = document.querySelector('[data-wb-output]');
    const meta = document.querySelector('[data-wb-meta]');
    return `META:${meta ? meta.textContent || '' : ''}\nOUTPUT:${o ? o.textContent || '' : ''}\nBODY:${document.body.innerText || ''}`;
  });
  t.note(`result text=${out.slice(0, 800).replace(/\s+/g, ' ')}`);

  t.assert(!/tool error|invalid|error/i.test((await t.errorText().catch(() => '')) || ''), 'no tool error shown');
  t.assert(out.includes('20,768.03'), 'future balance contains expected 20,768.03');
  t.assert(out.includes('17,000.00'), 'total contributions contains expected 17,000.00');
  t.assert(out.includes('3,768.03'), 'total interest contains expected 3,768.03');
  t.assert(/Future Balance/i.test(out), 'output labels Future Balance');
  t.assert(/Future value/i.test(out), 'output labels Future value');

  // Also try sample as secondary sanity? Not required; custom already done.
  // Ensure no downloads are required for this calculator (table output is the result).
  const dl = await t.saveDownloads().catch(() => []);
  t.note(`downloads=${JSON.stringify(dl || [])}`);
}
