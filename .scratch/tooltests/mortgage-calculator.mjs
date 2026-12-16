export default async function run(t) {
  // Realistic customer scenario: home buyer checking a $375k loan,
  // 6.25% annual rate, 25-year term (distinct from defaults 300k / 4.5% / 30y).
  const principal = 375000;
  const ratePct = 6.25;
  const years = 25;

  const mRate = ratePct / 100 / 12;
  const n = years * 12;
  const monthly = (principal * mRate * Math.pow(1 + mRate, n)) / (Math.pow(1 + mRate, n) - 1);
  const totalPaid = monthly * n;
  const totalInterest = totalPaid - principal;
  const fmt = (v) => new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
  const expectedMonthly = fmt(monthly);
  const expectedTotal = fmt(totalPaid);
  const expectedInterest = fmt(totalInterest);
  t.note(`expected monthly=${expectedMonthly} total=${expectedTotal} interest=${expectedInterest} for P=${principal} r=${ratePct}% y=${years}`);

  await t.goto();

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/mortgage/i.test(heading || ''), `heading mentions mortgage: ${heading}`);

  // Controls present
  const principalCount = await t.page.locator('input[name="principal"]').count();
  const rateCount = await t.page.locator('input[name="rate"]').count();
  const yearsCount = await t.page.locator('input[name="years"]').count();
  t.assert(principalCount > 0, 'principal input present');
  t.assert(rateCount > 0, 'rate input present');
  t.assert(yearsCount > 0, 'years input present');

  const btnCount = await t.page.getByRole('button', { name: /calculate mortgage/i }).count();
  t.assert(btnCount > 0, 'Calculate Mortgage button present');

  // Label sanity (customer-visible)
  const bodyBefore = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/mortgage principal/i.test(bodyBefore), 'Mortgage principal label visible');
  t.assert(/annual interest rate/i.test(bodyBefore), 'Annual interest rate label visible');
  t.assert(/loan term/i.test(bodyBefore), 'Loan term label visible');

  // Fill custom realistic values (via harness fill by name attr)
  await t.fill('principal', principal);
  await t.fill('rate', ratePct);
  await t.fill('years', years);
  await t.page.waitForTimeout(300);

  const vals = await t.page.evaluate(() => ({
    principal: document.querySelector('input[name="principal"]')?.value,
    rate: document.querySelector('input[name="rate"]')?.value,
    years: document.querySelector('input[name="years"]')?.value,
  }));
  t.note(`input values after fill: ${JSON.stringify(vals)}`);
  t.assert(String(vals.principal) === String(principal), `principal filled = ${principal}`);
  t.assert(String(vals.rate) === String(ratePct), `rate filled = ${ratePct}`);
  t.assert(String(vals.years) === String(years), `years filled = ${years}`);

  // Run the tool the way a customer would
  await t.clickButton(/calculate mortgage/i);

  // Poll specifically for the expected result (output stage starts with placeholder text)
  let output = '';
  let found = false;
  for (let i = 0; i < 40; i++) {
    await t.page.waitForTimeout(400);
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    }).catch(() => '');
    if (output.includes(expectedMonthly)) { found = true; break; }
    const err = await t.page.evaluate(() => {
      const e = document.querySelector('[data-wb-error]');
      return e && !e.hidden ? (e.textContent || '').trim() : '';
    }).catch(() => '');
    if (err) { t.note(`error during poll: ${err}`); break; }
  }
  // Also let harness settle logic run / capture any download if present
  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'unknown' }));
  t.note(`settled=${settled.kind} output=${output.slice(0, 500)}`);
  if (!output) {
    output = await t.page.locator('[data-wb-output]').innerText().catch(() => '');
  }
  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  const combined = `${output}\n${bodyAfter}`;
  t.note(`output text: ${output.slice(0, 800)}`);

  const errText = await t.page.evaluate(() => {
    const e = document.querySelector('[data-wb-error]');
    return e ? ((e.hidden ? '' : e.textContent) || '').trim() : '';
  }).catch(() => '');
  t.assert(!errText, `no tool error (got: ${errText || 'none'})`);
  t.assert(found || output.includes(expectedMonthly), `output contains expected monthly payment ${expectedMonthly}`);
  t.assert(combined.includes('Monthly Payment') || output.includes('Monthly'), 'output mentions Monthly Payment');
  t.assert(combined.includes(expectedTotal), `output contains expected total repayment ${expectedTotal}`);
  t.assert(combined.includes(expectedInterest), `output contains expected total interest ${expectedInterest}`);
  t.assert(/total interest/i.test(combined), 'output mentions Total Interest');

  // Optional download check: if a download link exists, exercise it; otherwise text result is the deliverable.
  const hasDownload = await t.clickDownloadLink().catch(() => false);
  if (hasDownload) {
    const saved = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(saved)}`);
    if (saved.length) {
      t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty if offered');
    }
  } else {
    t.note('no download link offered; verified via output text');
  }

  await t.screenshot().catch(() => {});
}
