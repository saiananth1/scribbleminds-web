export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/split bill calculator/i.test(h), `heading is Split Bill Calculator (got "${h.trim()}")`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/total bill/i.test(bodyText), 'label Total bill present');
  t.assert(/tip \(%\)/i.test(bodyText), 'label Tip (%) present');
  t.assert(/people splitting/i.test(bodyText), 'label People splitting present');

  const amtCount = await t.page.locator('input[name="amount"]').count();
  const rateCount = await t.page.locator('input[name="rate"]').count();
  const peopleCount = await t.page.locator('input[name="people"]').count();
  t.assert(amtCount > 0, `amount input present (count=${amtCount})`);
  t.assert(rateCount > 0, `rate input present (count=${rateCount})`);
  t.assert(peopleCount > 0, `people input present (count=${peopleCount})`);

  const runBtnCount = await t.page.getByRole('button', { name: /split bill/i }).count();
  t.assert(runBtnCount > 0, `Split Bill action button present (count=${runBtnCount})`);

  // PRIMARY real use case with OWN realistic input (not defaults 120 / 10% / 4):
  // Group dinner: $240.00 bill, 20% tip, split among 3 people.
  // Expected: tip 48.00, total 288.00, per person 96.00
  await t.fill('amount', '240');
  await t.fill('rate', '20');
  await t.fill('people', '3');

  const vals = await t.page.evaluate(() => ({
    amount: document.querySelector('input[name="amount"]')?.value || '',
    rate: document.querySelector('input[name="rate"]')?.value || '',
    people: document.querySelector('input[name="people"]')?.value || '',
  }));
  t.note(`filled values: ${JSON.stringify(vals)}`);
  t.assert(vals.amount === '240', `amount field = 240 (got ${vals.amount})`);
  t.assert(vals.rate === '20', `rate field = 20 (got ${vals.rate})`);
  t.assert(vals.people === '3', `people field = 3 (got ${vals.people})`);

  // Run the way a customer would
  await t.clickButton(/split bill/i);
  // This tool live-runs on mount with defaults, so waitSettled() can return
  // instantly on the stale default output. Poll explicitly for the NEW result.
  let settled = { kind: 'timeout', error: '' };
  try {
    await t.page.waitForFunction(
      () => (document.querySelector('[data-wb-output]')?.textContent || '').includes('96.00'),
      null,
      { timeout: 20000 },
    );
    settled = { kind: 'output', error: '' };
  } catch {
    const s = await t.waitSettled(3000);
    settled = s;
    // extra grace polling
    await t.page.waitForTimeout(2000);
  }
  t.note(`settled kind=${settled.kind} error=${settled.error || ''}`);

  let output = await t.outputText();
  if (!output) {
    output = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-output]');
      return el ? (el.textContent || '').trim() : '';
    }).catch(() => '');
  }
  if (!output) {
    // fallback: whole body (output region may be a table outside data-wb-output text capture in some builds)
    output = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  }
  t.note(`output: ${(output || '').replace(/\s+/g, ' ').slice(0, 800)}`);

  const err = await t.errorText();
  t.assert(!err, `no tool error shown (error="${err}")`);
  t.assert(settled.kind !== 'error', `tool did not settle as error (kind=${settled.kind})`);
  t.assert(!!output && output.length > 0, 'output text non-empty');

  t.assert(/240\.00/.test(output), 'output contains Subtotal 240.00');
  t.assert(/48\.00/.test(output), 'output contains Tip 48.00 (20% of 240)');
  t.assert(/288\.00/.test(output), 'output contains Total Bill 288.00 (240+48)');
  t.assert(/96\.00/.test(output), 'output contains Per Person 96.00 (288/3)');
  t.assert(/per person/i.test(output), 'output mentions per person');
  t.assert(/tip/i.test(output), 'output mentions Tip');
  t.assert(/total bill|subtotal/i.test(output), 'output mentions Total Bill/Subtotal rows');

  // Download check if offered (calculator may be text/table only)
  const hasDl = await t.page.getByRole('link', { name: /download/i }).count().catch(() => 0);
  t.note(`download links present: ${hasDl}`);
  if (hasDl) {
    await t.clickDownloadLink();
    const dl = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(dl)}`);
    t.assert(dl.length > 0 && dl.every((d) => d.bytes > 0), 'download(s) non-empty if offered');
  } else {
    t.note('no download offered - text/table output is the result for this calculator');
  }

  await t.screenshot();
}
