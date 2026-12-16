export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Loan/i.test(heading), `heading mentions Loan: "${heading.trim()}"`);

  // Controls present with expected names/defaults
  const fields = await t.page.evaluate(() => {
    const names = [...document.querySelectorAll('input[name], select[name], textarea[name]')].map((e) => e.getAttribute('name'));
    const labels = [...document.querySelectorAll('label')].map((e) => (e.textContent || '').trim());
    const btns = [...document.querySelectorAll('button')].map((e) => (e.textContent || '').trim());
    return { names, labels, btns };
  });
  t.note(`fields=${fields.names.join(',')} labels=${fields.labels.join(' | ')}`);
  t.assert(fields.names.includes('principal'), 'has principal (Loan amount) field');
  t.assert(fields.names.includes('rate'), 'has rate field');
  t.assert(fields.names.includes('years'), 'has years field');
  t.assert(fields.labels.some((l) => /Loan amount/i.test(l)), 'label Loan amount present');
  t.assert(fields.labels.some((l) => /Annual interest rate/i.test(l)), 'label Annual interest rate present');
  t.assert(fields.labels.some((l) => /Term \(years\)/i.test(l)), 'label Term (years) present');
  t.assert(fields.btns.some((b) => /Calculate Loan/i.test(b)), 'Calculate Loan button present');

  // PRIMARY real use case: custom realistic car loan, not the defaults / not just Try sample
  // $20,000 at 7.5% APR for 3 years
  const P = 20000, annualPct = 7.5, years = 3;
  await t.fill('principal', String(P));
  await t.fill('rate', String(annualPct));
  await t.fill('years', String(years));

  const vals = await t.page.evaluate(() => ({
    principal: document.querySelector('input[name="principal"]')?.value,
    rate: document.querySelector('input[name="rate"]')?.value,
    years: document.querySelector('input[name="years"]')?.value,
  }));
  t.note(`filled values: ${JSON.stringify(vals)}`);
  t.assert(vals.principal === '20000' && vals.rate === '7.5' && vals.years === '3', 'custom values entered in fields');

  await t.clickButton('Calculate Loan');
  // Page may auto-render a default result on load, so poll until the custom
  // monthly payment appears (or timeout), rather than returning on first output.
  const r0 = (annualPct / 100) / 12;
  const n0 = years * 12;
  const monthly0 = (P * r0 * Math.pow(1 + r0, n0)) / (Math.pow(1 + r0, n0) - 1);
  const expMonthlyEarly = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(monthly0);
  let settled = { kind: 'timeout', error: '' };
  for (let i = 0; i < 30; i++) {
    await t.page.waitForTimeout(500);
    const txt = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-output]');
      return ((el && el.textContent) || document.body.innerText || '');
    }).catch(() => '');
    if (txt.includes(expMonthlyEarly)) { settled = { kind: 'output', error: '' }; break; }
    const err = await t.errorText().catch(() => '');
    if (err) { settled = { kind: 'error', error: err }; break; }
  }
  t.note(`settled kind=${settled.kind} error=${settled.error || ''} waitedFor=${expMonthlyEarly}`);

  // Gather output: workbench output region first, fall back to body text for row rendering
  let out = '';
  try { out = (await t.page.locator('[data-wb-output]').first().textContent()) || ''; } catch {}
  if (!out || !/Monthly/i.test(out)) {
    try { out = (await t.page.evaluate(() => document.body.innerText || '')) || out; } catch {}
  }
  const compact = out.replace(/\s+/g, ' ');
  t.note(`output excerpt: ${compact.slice(0, 600)}`);
  t.assert(settled.kind !== 'error', `no tool error (settled=${settled.kind} ${settled.error || ''})`);
  t.assert(/Monthly Payment/i.test(compact), 'output contains Monthly Payment label');
  t.assert(/Total Repayment/i.test(compact), 'output contains Total Repayment label');
  t.assert(/Total Interest/i.test(compact), 'output contains Total Interest label');

  // Independently compute expected values with standard amortization formula
  const r = (annualPct / 100) / 12;
  const n = years * 12;
  const monthly = (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
  const total = monthly * n;
  const interest = total - P;
  const fmt = (x) => new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(x);
  const expMonthly = fmt(monthly);       // 622.12
  const expTotal = fmt(total);           // 22,396.48 (approx, computed)
  const expInterest = fmt(interest);     // 2,396.48
  t.note(`expected monthly=${expMonthly} total=${expTotal} interest=${expInterest}`);
  t.assert(compact.includes(expMonthly), `output contains expected monthly payment ${expMonthly}`);
  t.assert(compact.includes(expTotal), `output contains expected total repayment ${expTotal}`);
  t.assert(compact.includes(expInterest), `output contains expected total interest ${expInterest}`);

  // Sanity: monthly is not the default-loan value (50000/6%/10y would be ~555.10)
  t.assert(!compact.includes('555.10') || compact.includes(expMonthly), 'result reflects custom input, not defaults');

  // Downloads are not expected for this calculator; just record if any appeared
  const dz = await t.saveDownloads();
  if (dz.length) t.note(`downloads: ${JSON.stringify(dz)}`);
}
