export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /CTR/i.test(h), `heading mentions CTR: ${h}`);
  t.assert(/CPM/i.test(h || '') && /CPC/i.test(h || ''), `heading mentions CPM & CPC: ${h}`);

  // Controls present
  const impCount = await t.page.locator('input[name="impressions"]').count();
  const clicksCount = await t.page.locator('input[name="clicks"]').count();
  const spendCount = await t.page.locator('input[name="spend"]').count();
  t.assert(impCount > 0, `impressions input present (count=${impCount})`);
  t.assert(clicksCount > 0, `clicks input present (count=${clicksCount})`);
  t.assert(spendCount > 0, `spend input present (count=${spendCount})`);

  // Labels visible (real-customer cues)
  const bodyBefore = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  t.assert(/Impressions/i.test(bodyBefore), 'Impressions label visible');
  t.assert(/Clicks/i.test(bodyBefore), 'Clicks label visible');
  t.assert(/Total ad spend|Ad spend/i.test(bodyBefore), 'Total ad spend label visible');

  const calcButtons = await t.page.getByRole('button', { name: /Calculate Ad Metrics/i }).count();
  t.assert(calcButtons > 0, `Calculate Ad Metrics button present (count=${calcButtons})`);

  // PRIMARY real use case with OWN realistic input (not defaults / not Try sample):
  // Campaign: 180,000 impressions, 5,400 clicks, $1,620 spend
  // Expected: CTR = 5400/180000*100 = 3.000% (meta 3.00%), CPM = 1620/180000*1000 = 9.00, CPC = 1620/5400 = 0.30
  await t.fill('impressions', '180000');
  await t.fill('clicks', '5400');
  await t.fill('spend', '1620');
  await t.page.waitForTimeout(300);

  const impVal = await t.page.locator('input[name="impressions"]').first().inputValue().catch(() => '');
  const clicksVal = await t.page.locator('input[name="clicks"]').first().inputValue().catch(() => '');
  const spendVal = await t.page.locator('input[name="spend"]').first().inputValue().catch(() => '');
  t.note(`filled impressions=${impVal} clicks=${clicksVal} spend=${spendVal}`);
  t.assert(String(impVal) === '180000', `impressions filled 180000 (got ${impVal})`);
  t.assert(String(clicksVal) === '5400', `clicks filled 5400 (got ${clicksVal})`);
  t.assert(String(spendVal) === '1620', `spend filled 1620 (got ${spendVal})`);

  // Run the tool the way a customer would
  await t.clickButton(/Calculate Ad Metrics/i);
  const settled = await t.waitSettled(15000);
  t.note(`settled: ${settled.kind} ${settled.error || ''}`);

  let outText = '';
  try { outText = await t.outputText(); } catch {}
  const bodyText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  // Prefer the workbench output region; fall back to body if it rendered elsewhere
  const combined = outText && outText.length > 10 ? outText : `${outText}\n${bodyText}`;
  t.note(`output-snippet: ${combined.slice(0, 800).replace(/\s+/g, ' ')}`);

  t.assert(settled.kind === 'output' || combined.length > 0, `tool produced output (kind=${settled.kind})`);
  t.assert(/CTR/.test(combined), 'output mentions CTR');
  t.assert(/CPM/.test(combined), 'output mentions CPM');
  t.assert(/CPC/.test(combined), 'output mentions CPC');
  t.assert(combined.includes('3.000%') || combined.includes('3.00%'), 'output contains expected CTR 3.000%/3.00% for 5400/180000');
  t.assert(combined.includes('9.00') || /CPM[^0-9]*9(\.00)?\b/.test(combined), 'output contains expected CPM 9.00 for 1620/180000*1000');
  t.assert(combined.includes('0.30') || /CPC[^0-9]*0(\.30)?\b/.test(combined), 'output contains expected CPC 0.30 for 1620/5400');

  let errText = '';
  try { errText = await t.errorText(); } catch {}
  t.assert(!errText, `no tool error displayed (err="${errText}")`);

  // Optional download check: text/table output is primary for this calculator
  const hadDownloadLink = await t.page.evaluate(() => {
    return [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && (a.hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
  }).catch(() => false);
  t.note(`hasDownloadLink=${hadDownloadLink}`);
  if (hadDownloadLink) {
    await t.clickDownloadLink();
    await t.page.waitForTimeout(800).catch(() => {});
  }
  const saved = await t.saveDownloads().catch(() => []);
  t.note(`downloads: ${JSON.stringify(saved)}`);
  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 0), 'any download(s) non-empty');
  }
}
