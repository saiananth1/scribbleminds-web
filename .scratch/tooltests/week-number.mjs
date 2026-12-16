export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/ISO Week Number/i.test(heading), `heading is ISO Week Number lookup: ${heading}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body snippet: ${bodyText.slice(0, 500).replace(/\n+/g, ' | ')}`);
  t.assert(/Calendar date/i.test(bodyText), 'Calendar date label/control present');
  t.assert(/Check Week Number/i.test(bodyText), 'Check Week Number primary action present');

  const dateCount = await t.page.locator('input[name="date"][type="date"], input[type="date"]').count();
  t.assert(dateCount >= 1, `at least 1 date input present (found ${dateCount})`);

  async function getCombined() {
    const parts = await t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      const m = document.querySelector('[data-wb-meta]');
      return `${m ? m.textContent || '' : ''} | ${o ? o.textContent || '' : ''}`;
    }).catch(() => '');
    const ot = await t.outputText().catch(() => '');
    return `${parts} ${ot}`.trim();
  }
  async function pollFor(needle, ms = 15000) {
    const start = Date.now();
    let last = '';
    while (Date.now() - start < ms) {
      last = await getCombined();
      if (last.includes(needle)) return last;
      await t.page.waitForTimeout(300);
    }
    return last;
  }
  async function fillDate(value) {
    let filled = false;
    try { await t.fill('date', value); filled = true; }
    catch (e) {
      t.note(`t.fill('date') failed (${String(e.message || e).slice(0, 200)}), falling back`);
      try { await t.page.locator('input[type="date"]').first().fill(value); filled = true; }
      catch (e2) { t.note(`fallback failed: ${String(e2.message || e2).slice(0, 200)}`); }
    }
    t.assert(filled, `date input filled with ${value}`);
    const v = await t.page.evaluate(() => {
      const el = document.querySelector('input[name="date"], input[type="date"]');
      return el ? el.value : '';
    }).catch(() => '');
    t.note(`date value after fill: ${v}`);
    t.assert(v === value, `date field holds ${value} (got ${v})`);
  }

  // PRIMARY custom case (distinct from default 2026-12-12):
  // Leap day 2024-02-29 (Thursday) -> ISO Week 9, Day 60 of 2024 (Jan 31 + Feb 29).
  // Independently verified via Python isocalendar: (2024, 9, 4), tm_yday 60.
  await fillDate('2024-02-29');

  let clicked = false;
  try { await t.clickButton(/Check Week Number/); clicked = true; }
  catch (e) { t.note(`clickButton failed: ${String(e.message || e).slice(0, 200)}`); }
  t.assert(clicked, 'clicked Check Week Number primary button');

  // Poll until output reflects OUR date (default would be ISO Week 50).
  const combined1 = await pollFor('ISO Week 9', 15000);
  t.note(`combined1: ${combined1.slice(0, 600)}`);
  const settled1 = await t.waitSettled(8000);
  t.note(`settled1 kind=${settled1.kind} error=${settled1.error || ''}`);

  t.assert(combined1.length > 0, 'output non-empty after Check');
  t.assert(!/Enter input or click Try sample/i.test(combined1), 'placeholder replaced by real result');
  t.assert(/ISO Week 9\b/.test(combined1), `output contains ISO Week 9 for 2024-02-29 (got: ${combined1.slice(0, 400)})`);
  t.assert(/\b60\b/.test(combined1), `output contains Day of Year 60 for 2024-02-29 (got: ${combined1.slice(0, 400)})`);
  t.assert(/Thursday/i.test(combined1), `output contains Thursday weekday for 2024-02-29 (got: ${combined1.slice(0, 400)})`);
  t.assert(/2024/.test(combined1), `output contains year 2024 (got: ${combined1.slice(0, 400)})`);
  t.assert(!/ISO Week 50/.test(combined1), 'output is not stale default (ISO Week 50 for 2026-12-12)');
  t.assert(settled1.kind !== 'error', `no tool error on primary case (${settled1.error || settled1.kind})`);

  // SECOND custom case: year-boundary edge 2023-01-01 (Sunday)
  // -> ISO Week 52 (of 2022), Day 1 of 2023.
  await fillDate('2023-01-01');
  let clicked2 = false;
  try { await t.clickButton(/Check Week Number/); clicked2 = true; }
  catch (e) { t.note(`clickButton 2 failed: ${String(e.message || e).slice(0, 200)}`); }
  t.assert(clicked2, 'clicked Check Week Number for second case');

  const combined2 = await pollFor('ISO Week 52', 15000);
  t.note(`combined2: ${combined2.slice(0, 600)}`);
  t.assert(/ISO Week 52\b/.test(combined2), `output contains ISO Week 52 for 2023-01-01 (got: ${combined2.slice(0, 400)})`);
  t.assert(/\bDay 1\b|Day of Year[^0-9]*1\b/.test(combined2), `output contains Day 1 for 2023-01-01 (got: ${combined2.slice(0, 400)})`);
  t.assert(/Sunday/i.test(combined2), `output contains Sunday weekday for 2023-01-01 (got: ${combined2.slice(0, 400)})`);

  const err = await t.errorText().catch(() => '');
  t.note(`final errorText: ${err}`);
  t.assert(!err, `no final tool error shown (${err || 'none'})`);

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  if (dl.length) t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty if present');

  await t.screenshot().catch(() => {});
}
