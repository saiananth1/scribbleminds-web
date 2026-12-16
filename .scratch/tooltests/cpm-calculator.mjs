export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/CPM Calculator/i.test(h || ''), `heading is CPM Calculator: ${h}`);

  // Controls present
  const impCount = await t.page.locator('input[name="impressions"]').count();
  const spendCount = await t.page.locator('input[name="spend"]').count();
  const clicksCount = await t.page.locator('input[name="clicks"]').count();
  t.assert(impCount > 0, `impressions input present (count=${impCount})`);
  t.assert(spendCount > 0, `spend input present (count=${spendCount})`);
  t.assert(clicksCount > 0, `clicks input present (count=${clicksCount})`);

  const calcButtons = await t.page.getByRole('button', { name: /Calculate CPM/i }).count();
  t.assert(calcButtons > 0, `Calculate CPM button present (count=${calcButtons})`);

  // Primary real use case with OWN realistic input (not defaults, not Try sample):
  // Campaign: 250,000 impressions, $1,250 spend, 5,000 clicks
  // Expected: CPM = 1250/250000*1000 = 5.00, CTR = 5000/250000*100 = 2.000%, CPC = 1250/5000 = 0.25
  await t.fill('impressions', '250000');
  await t.fill('spend', '1250');
  await t.fill('clicks', '5000');
  await t.page.waitForTimeout(300);

  const impVal = await t.page.locator('input[name="impressions"]').first().inputValue().catch(() => '');
  const spendVal = await t.page.locator('input[name="spend"]').first().inputValue().catch(() => '');
  const clicksVal = await t.page.locator('input[name="clicks"]').first().inputValue().catch(() => '');
  t.note(`filled impressions=${impVal} spend=${spendVal} clicks=${clicksVal}`);
  t.assert(String(impVal) === '250000', `impressions filled 250000 (got ${impVal})`);
  t.assert(String(spendVal) === '1250', `spend filled 1250 (got ${spendVal})`);
  t.assert(String(clicksVal) === '5000', `clicks filled 5000 (got ${clicksVal})`);

  // Run the tool the way a customer would
  await t.clickButton(/Calculate CPM/i);
  const settled = await t.waitSettled(15000);
  t.note(`settled: ${settled.kind} ${settled.error || ''}`);

  // Gather output semantically (workbench output area + body fallback)
  let outText = '';
  try { outText = await t.outputText(); } catch {}
  if (!outText) {
    outText = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-output]');
      return (el ? el.textContent : document.body.innerText) || '';
    }).catch(() => '');
  }
  // Also include full body for row checks if output area is narrow
  const bodyText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  const combined = `${outText}\n${bodyText}`;
  t.note(`output-snippet: ${combined.slice(0, 600).replace(/\s+/g, ' ')}`);

  t.assert(settled.kind === 'output' || combined.length > 0, `tool produced output (kind=${settled.kind})`);
  // Semantic verification of correctly transformed expected values
  t.assert(/CPM/.test(combined), 'output mentions CPM');
  t.assert(combined.includes('5.00'), 'output contains expected CPM 5.00 for 1250/250000*1000');
  t.assert(combined.includes('2.000%') || combined.includes('2.00%'), 'output contains expected CTR 2.000%/2.00% for 5000/250000');
  t.assert(combined.includes('0.25'), 'output contains expected CPC 0.25 for 1250/5000');

  // No error surface
  let errText = '';
  try { errText = await t.errorText(); } catch {}
  t.assert(!errText, `no tool error displayed (err="${errText}")`);

  // Optional download check: if a download link exists, capture it; text output is primary for this calc.
  const hadDownloadLink = await t.page.evaluate(() => {
    return [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && (a.hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
  }).catch(() => false);
  t.note(`hasDownloadLink=${hadDownloadLink}`);
  if (hadDownloadLink) {
    await t.clickDownloadLink();
    await t.waitSettled(5000).catch(() => {});
  }
  const saved = await t.saveDownloads().catch(() => []);
  t.note(`downloads: ${JSON.stringify(saved)}`);
  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 0), 'any download(s) non-empty');
  }
}
