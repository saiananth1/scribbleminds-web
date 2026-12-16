export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/Add \/ Subtract Days from Date/i.test(heading || ''), `heading is Add / Subtract Days from Date: ${heading}`);

  // Controls present: Base date (name=start, type=date) and Days to add (name=days, type=number), Calculate Date button
  const startCount = await t.page.locator('input[name="start"][type="date"]').count();
  const daysCount = await t.page.locator('input[name="days"][type="number"]').count();
  t.assert(startCount >= 1, `Base date field present (count=${startCount})`);
  t.assert(daysCount >= 1, `Days to add field present (count=${daysCount})`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Base date/.test(bodyText), 'label "Base date" visible');
  t.assert(/Days to add/.test(bodyText), 'label "Days to add (+/-)" visible');
  const calcBtnCount = await t.page.getByRole('button', { name: /Calculate Date/i }).count();
  t.assert(calcBtnCount >= 1, `Calculate Date button present (count=${calcBtnCount})`);

  // PRIMARY real use case (custom, not Try sample):
  // Project kickoff 2026-01-15 + 90 days = 2026-04-15
  // (Jan 15 +16d = Jan 31, +28d Feb (2026 not leap) = Feb 28 at +44, +31d Mar = Mar 31 at +75, +15d = Apr 15)
  await t.fill('start', '2026-01-15');
  await t.fill('days', '90');

  const startVal = await t.page.locator('input[name="start"]').first().inputValue().catch(() => '');
  const daysVal = await t.page.locator('input[name="days"]').first().inputValue().catch(() => '');
  t.note(`filled start=${startVal} days=${daysVal}`);
  t.assert(startVal === '2026-01-15', `start field holds 2026-01-15 (got ${startVal})`);
  t.assert(daysVal === '90', `days field holds 90 (got ${daysVal})`);

  // Helper: poll for expected text (workbench live-runs on mount with defaults,
  // and waitSettled returns instantly if placeholder/previous output exists)
  async function getCombined() {
    const out = await t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      const meta = document.querySelector('[data-wb-meta]');
      return `${meta ? meta.textContent || '' : ''} | ${o ? o.textContent || '' : ''}`.trim();
    }).catch(() => '');
    const ot = await t.outputText().catch(() => '');
    return `${out} ${ot}`;
  }
  async function pollFor(expected, ms = 15000) {
    const start = Date.now();
    let last = '';
    while (Date.now() - start < ms) {
      last = await getCombined();
      if (last.includes(expected)) return last;
      await t.page.waitForTimeout(300);
    }
    return last;
  }

  await t.clickButton(/Calculate Date/i);
  const settled = await t.waitSettled(30000);
  t.note(`settled1: ${settled.kind} error=${settled.error || ''} output=${(settled.output || '').slice(0, 300)}`);
  const combined1 = await pollFor('2026-04-15', 15000);
  t.note(`combined output1: ${combined1.slice(0, 500)}`);

  t.assert(settled.kind !== 'error', `no tool error after Calculate (kind=${settled.kind})`);
  t.assert(combined1.length > 0, 'output non-empty after Calculate');
  t.assert(/2026-04-15/.test(combined1), `output contains expected 2026-04-15 for 2026-01-15 + 90 days (got: ${combined1.slice(0, 300)})`);
  // Weekday in text form: 2026-04-15 is a Wednesday (toUTCString slice)
  t.assert(/Wed/i.test(combined1) || /2026-04-15/.test(combined1), 'output mentions Wed or ISO date');

  // SECOND custom case: subtracting days (negative offset)
  // 2026-03-01 - 14 days = 2026-02-15 (Feb 2026 has 28 days)
  await t.fill('start', '2026-03-01');
  await t.fill('days', '-14');
  await t.clickButton(/Calculate Date/i);
  const settled2 = await t.waitSettled(30000);
  t.note(`settled2: ${settled2.kind} error=${settled2.error || ''}`);
  const combined2 = await pollFor('2026-02-15', 15000);
  t.note(`combined output2: ${combined2.slice(0, 500)}`);
  t.assert(settled2.kind !== 'error', `no tool error on subtract case (kind=${settled2.kind})`);
  t.assert(/2026-02-15/.test(combined2), `output contains expected 2026-02-15 for 2026-03-01 - 14 days (got: ${combined2.slice(0, 300)})`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no final error text (got: ${err})`);

  await t.screenshot();
}
