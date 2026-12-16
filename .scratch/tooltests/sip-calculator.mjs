export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/SIP/i.test(h), `heading mentions SIP: ${h}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Monthly contribution/i.test(bodyText), 'monthly contribution label visible');
  t.assert(/Expected return/i.test(bodyText), 'expected return label visible');
  t.assert(/Duration \(years\)/i.test(bodyText), 'duration label visible');

  const monthlyCount = await t.page.locator('input[name="monthly"]').count();
  const rateCount = await t.page.locator('input[name="rate"]').count();
  const yearsCount = await t.page.locator('input[name="years"]').count();
  t.assert(monthlyCount > 0, `monthly input exists (count=${monthlyCount})`);
  t.assert(rateCount > 0, `rate input exists (count=${rateCount})`);
  t.assert(yearsCount > 0, `years input exists (count=${yearsCount})`);

  // PRIMARY real use case: custom realistic SIP $750/mo, 10%/yr, 20 years
  await t.fill('monthly', '750');
  await t.fill('rate', '10');
  await t.fill('years', '20');

  const afterMonthly = await t.page.locator('input[name="monthly"]').first().inputValue().catch(() => '');
  t.assert(afterMonthly === '750', `monthly field accepted 750 (got ${afterMonthly})`);

  await t.clickButton(/Calculate SIP/i);
  await t.waitSettled(15000);

  // Independent expected values
  const monthly = 750, rate = 10, years = 20;
  const r = rate / 100 / 12, n = years * 12;
  const fv = monthly * ((Math.pow(1 + r, n) - 1) / r) * (1 + r);
  const invested = monthly * n;
  const gains = fv - invested;
  const fmt = (v) => new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
  const expInvested = fmt(invested); // 180,000.00
  const expFv = fmt(fv);             // 574,272.68
  const expGains = fmt(gains);       // 394,272.68
  t.note(`expected invested=${expInvested} fv=${expFv} gains=${expGains}`);

  // Poll until output reflects OUR custom input (not default 500/12%/10y placeholder)
  let out = '';
  let full = '';
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    out = await t.outputText();
    full = await t.page.locator('body').innerText().catch(() => '');
    const combined = `${out}\n${full}`;
    if (combined.includes(expInvested) && combined.includes(expFv)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`outputText snippet: ${(out || '').slice(0, 500)}`);
  const combined = `${out}\n${full}`;
  const norm = combined.replace(/\s+/g, ' ');
  t.assert(norm.includes(expInvested), `output shows invested ${expInvested}`);
  t.assert(norm.includes(expFv), `output shows future/total value ${expFv}`);
  t.assert(norm.includes(expGains), `output shows estimated returns ${expGains}`);
  t.assert(!norm.includes('Future Value: USD 116,169') && norm.includes(expFv), 'output is custom-input result, not default placeholder');

  const err = await t.errorText();
  t.assert(!err, `no tool error (err=${err || 'none'})`);

  // If a download link exists, capture it as extra evidence (not required for calc output)
  const hasDl = await t.page.getByRole('link', { name: /Download/i }).count().catch(() => 0);
  if (hasDl > 0) {
    await t.clickDownloadLink();
    const saved = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(saved)}`);
    if (saved.length) t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
  } else {
    t.note('no download link for calculator; verified via text output');
  }
}
