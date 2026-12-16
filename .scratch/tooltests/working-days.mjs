export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading() || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/Working Days Calculator/i.test(heading), `heading is Working Days Calculator: "${heading}"`);

  // Controls: Start date + End date (type=date, name=start/end), Count Working Days button
  const startCount = await t.page.locator('input[name="start"][type="date"]').count();
  const endCount = await t.page.locator('input[name="end"][type="date"]').count();
  t.assert(startCount >= 1, `Start date field present (count=${startCount})`);
  t.assert(endCount >= 1, `End date field present (count=${endCount})`);

  const bodyBefore = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  t.assert(/Start date/.test(bodyBefore), 'label "Start date" visible');
  t.assert(/End date/.test(bodyBefore), 'label "End date" visible');
  const btnCount = await t.page.getByRole('button', { name: /Count Working Days/i }).count();
  t.assert(btnCount >= 1, `Count Working Days primary button present (count=${btnCount})`);

  async function getOutput() {
    return t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const meta = document.querySelector('[data-wb-meta]');
      const rows = out ? [...out.querySelectorAll('table tr')].map((tr) =>
        [...tr.querySelectorAll('td,th')].map((c) => (c.textContent || '').trim())) : [];
      return {
        meta: meta ? (meta.textContent || '').trim() : '',
        text: out ? (out.textContent || '').trim() : '',
        rows,
      };
    }).catch(() => ({ meta: '', text: '', rows: [] }));
  }
  function rowVal(rows, labelRe) {
    const r = rows.find((row) => row.length >= 2 && labelRe.test(row[0]));
    return r ? r[1] : '';
  }

  // PRIMARY real use case (custom, not Try sample):
  // One work week Mon 2026-03-02 .. Sun 2026-03-08 inclusive.
  // 2026-03-02 is a Monday, 2026-03-08 is a Sunday (verified calendrically).
  // Tool logic: totalDays = end-start diff = 6, weekdays inclusive = 5 (Mon-Fri),
  // weekend = totalDays+1-weekdays = 2, weeks = 6/7 = 0.86.
  // Meta expected: "6 calendar day(s) · 5 weekday(s)"
  await t.fill('start', '2026-03-02');
  await t.fill('end', '2026-03-08');
  const startVal = await t.page.locator('input[name="start"]').first().inputValue().catch(() => '');
  const endVal = await t.page.locator('input[name="end"]').first().inputValue().catch(() => '');
  t.note(`filled start=${startVal} end=${endVal}`);
  t.assert(startVal === '2026-03-02', `start field holds 2026-03-02 (got "${startVal}")`);
  t.assert(endVal === '2026-03-08', `end field holds 2026-03-08 (got "${endVal}")`);

  await t.clickButton(/Count Working Days/i);
  const settled = await t.waitSettled(30000);
  t.note(`settled1 kind=${settled.kind} error=${settled.error || ''} output=${(settled.output || '').slice(0, 400)}`);
  await t.page.waitForTimeout(500);

  const o1 = await getOutput();
  t.note(`case1 meta="${o1.meta}" rows=${JSON.stringify(o1.rows)}`);
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1 && settled.kind !== 'error', `no tool error on primary case${err1 ? `: ${err1}` : ''}`);
  t.assert(settled.kind === 'output', `tool produced output (kind=${settled.kind})`);
  t.assert(o1.text.length > 0, 'output table non-empty');

  // Semantic checks against independently computed Mon-Sun week values
  t.assert(/6 calendar day/.test(o1.meta) && /5 weekday/.test(o1.meta),
    `meta shows 6 calendar day(s) · 5 weekday(s) for 2026-03-02..2026-03-08 (got "${o1.meta}")`);
  t.assert(rowVal(o1.rows, /Calendar days/i) === '6',
    `Calendar days row = 6 (got "${rowVal(o1.rows, /Calendar days/i)}")`);
  t.assert(rowVal(o1.rows, /Weeks/i) === '0.86 weeks',
    `Weeks row = 0.86 weeks (got "${rowVal(o1.rows, /Weeks/i)}")`);
  t.assert(rowVal(o1.rows, /Working days/i) === '5',
    `Working days (Mon-Fri inclusive) row = 5 (got "${rowVal(o1.rows, /Working days/i)}")`);
  t.assert(rowVal(o1.rows, /Weekend days/i) === '2',
    `Weekend days row = 2 (got "${rowVal(o1.rows, /Weekend days/i)}")`);

  // SECOND custom case: two Mon-Fri weeks with one weekend between
  // Mon 2026-06-01 .. Fri 2026-06-12 inclusive: weekdays=10 (Jun1-5 + Jun8-12),
  // diff=11, weekend=2, weeks=11/7=1.57. Proves result recomputes, not default/sample.
  await t.fill('start', '2026-06-01');
  await t.fill('end', '2026-06-12');
  t.assert((await t.page.locator('input[name="start"]').first().inputValue().catch(() => '')) === '2026-06-01',
    'second case start holds 2026-06-01');
  t.assert((await t.page.locator('input[name="end"]').first().inputValue().catch(() => '')) === '2026-06-12',
    'second case end holds 2026-06-12');
  await t.clickButton(/Count Working Days/i);
  await t.page.waitForTimeout(1500);
  const o2 = await getOutput();
  t.note(`case2 meta="${o2.meta}" rows=${JSON.stringify(o2.rows)}`);
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error on second case${err2 ? `: ${err2}` : ''}`);
  t.assert(/11 calendar day/.test(o2.meta) && /10 weekday/.test(o2.meta),
    `meta shows 11 calendar day(s) · 10 weekday(s) for 2026-06-01..2026-06-12 (got "${o2.meta}")`);
  t.assert(rowVal(o2.rows, /Working days/i) === '10',
    `second case Working days row = 10 (got "${rowVal(o2.rows, /Working days/i)}")`);
  t.assert(rowVal(o2.rows, /Weekend days/i) === '2',
    `second case Weekend days row = 2 (got "${rowVal(o2.rows, /Weekend days/i)}")`);
  t.assert(rowVal(o2.rows, /Calendar days/i) === '11',
    `second case Calendar days row = 11 (got "${rowVal(o2.rows, /Calendar days/i)}")`);

  await t.screenshot();
}
