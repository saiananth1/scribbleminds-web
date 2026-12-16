export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/salary/i.test(heading), `page heading mentions salary: ${heading}`);

  // Verify primary controls exist as a customer would see them
  const bodyText0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Annual salary/i.test(bodyText0), 'Annual salary field label present');
  t.assert(/Hours per week/i.test(bodyText0), 'Hours per week field label present');

  const convertBtn = t.page.getByRole('button', { name: /Convert Salary/i }).first();
  t.assert(await convertBtn.count() > 0, 'Convert Salary primary button present');

  // Count number inputs (annual + hours)
  const numInputs = await t.page.locator('input[type="number"], input[name="annual"], input[name="hours"]').count();
  t.assert(numInputs >= 2, `at least 2 salary/hours inputs present (count=${numInputs})`);

  // Primary real use case with OWN realistic input (distinct from defaults 80000/40):
  // $104,000/year at 40 hrs/week => $50.00/hr, $2,000.00/week, $4,000.00 bi-weekly,
  // $8,666.67/month, $104,000.00 annual
  let filled = false;
  try {
    await t.fill('annual', '104000');
    await t.fill('hours', '40');
    filled = true;
  } catch (e) {
    t.note(`t.fill by name failed (${e.message}), falling back to raw locators`);
    // Fallback: fill first two number/text inputs in order
    const inputs = t.page.locator('input[type="number"], input:not([type="hidden"])');
    const c = await inputs.count();
    if (c >= 2) {
      await inputs.nth(0).fill('104000');
      await inputs.nth(1).fill('40');
      filled = true;
    }
  }
  t.assert(filled, 'filled annual=104000 and hours=40');

  // Verify the values actually stuck in the fields
  const afterFill = await t.page.evaluate(() => {
    const els = [...document.querySelectorAll('input')].map((el) => ({
      name: el.name || el.id || '',
      type: el.type || '',
      value: el.value,
    }));
    return els;
  }).catch(() => []);
  t.note(`inputs after fill: ${JSON.stringify(afterFill)}`);
  t.assert(afterFill.some((i) => i.value === '104000'), 'annual input shows 104000');
  t.assert(afterFill.some((i) => i.value === '40'), 'hours input shows 40');

  // Run the tool the way a customer would.
  // NB: page auto-runs on mount with defaults (80000), so [data-wb-output] is
  // pre-populated and waitSettled() returns instantly on stale output.
  // Poll explicitly for the NEW result instead of trusting first output.
  await t.clickButton(/Convert Salary/i);
  let settled = { kind: 'timeout', error: '' };
  for (let attempt = 0; attempt < 30; attempt++) {
    await t.page.waitForTimeout(500);
    const cur = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '') : '';
    }).catch(() => '');
    if (cur.includes('104,000.00')) { settled = { kind: 'output', error: '' }; break; }
    if (attempt === 10) {
      t.note('104k result not yet after 5s, clicking Convert Salary again');
      await t.clickButton(/Convert Salary/i).catch(() => {});
    }
    if (attempt === 20) {
      // Re-fill via keyboard in case live-run race reset anything, then click again
      const vals = await t.page.evaluate(() => [...document.querySelectorAll('input')].map((el) => el.value));
      t.note(`inputs at 10s poll: ${JSON.stringify(vals)} curOutput=${cur.slice(0, 200)}`);
    }
  }
  t.note(`settled: ${settled.kind}`);

  // Gather output from harness output region + full body as fallback evidence
  let output = '';
  try { output = (await t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    return out ? (out.textContent || '') : '';
  })) || ''; } catch {}
  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  const combined = `${output}\n${bodyText}`;
  t.note(`output snippet: ${(output || bodyText).slice(0, 600)}`);

  const err = settled.kind === 'error' ? settled.error : '';
  t.assert(!err, `no tool error${err ? ': ' + err : ''}`);

  // Semantic verification of correctly transformed values
  t.assert(combined.includes('50.00'), 'output contains hourly $50.00 (104000/(40*52))');
  t.assert(combined.includes('2,000.00'), 'output contains weekly 2,000.00 (104000/52)');
  t.assert(combined.includes('4,000.00'), 'output contains bi-weekly 4,000.00 (104000/26)');
  t.assert(combined.includes('8,666.67'), 'output contains monthly 8,666.67 (104000/12)');
  t.assert(combined.includes('104,000.00'), 'output contains annual 104,000.00');
  t.assert(/Hourly/i.test(combined), 'output labels Hourly row');
  t.assert(/Weekly/i.test(combined), 'output labels Weekly row');
  t.assert(/Monthly/i.test(combined), 'output labels Monthly row');

  // If a download/copy affordance exists, try it (non-fatal if absent - text output is primary)
  const hasDownload = await t.page.evaluate(() =>
    [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || ''))).catch(() => false);
  if (hasDownload) {
    await t.clickDownloadLink();
    const dl = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(dl)}`);
    if (dl.length) t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty');
  } else {
    t.note('no download link present; verified via output text');
  }
}
