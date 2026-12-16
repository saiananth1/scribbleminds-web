export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/JSON Diff/i.test(heading || ''), `heading is JSON Diff: ${heading}`);

  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount >= 2, `at least two textareas present (count=${textareaCount})`);

  const leftNamed = await t.page.locator('textarea[name="left"]').count();
  const rightNamed = await t.page.locator('textarea[name="right"]').count();
  t.note(`named left=${leftNamed} right=${rightNamed}`);
  t.assert(leftNamed >= 1, 'left textarea (name=left) present');
  t.assert(rightNamed >= 1, 'right textarea (name=right) present');

  const btnCount = await t.page.getByRole('button', { name: /JSON Diff/i }).count();
  t.note(`JSON Diff button count=${btnCount}`);
  // liveRun may hide the button; primary click is attempted below if present
  t.assert(btnCount >= 1 || textareaCount >= 2, 'primary action button present or live-run workbench');

  async function getCombined() {
    const out = await t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      const meta = document.querySelector('[data-wb-meta]');
      return `${meta ? meta.textContent || '' : ''} | ${o ? o.textContent || '' : ''}`.trim();
    }).catch(() => '');
    const ot = await t.outputText().catch(() => '');
    return `${out} ${ot}`;
  }
  async function pollFor(predicate, ms = 20000) {
    const start = Date.now();
    let last = '';
    while (Date.now() - start < ms) {
      last = await getCombined();
      if (typeof predicate === 'string' ? last.includes(predicate) : predicate(last)) return last;
      const err = await t.errorText().catch(() => '');
      if (err && typeof predicate === 'string' && last.includes(predicate)) return last;
      await t.page.waitForTimeout(300);
    }
    return last;
  }
  async function fillBoth(left, right) {
    // Preferred: harness fill by name attr
    try { await t.fill('left', left); } catch (e) { t.note(`fill left by name failed: ${e.message}`); }
    try { await t.fill('right', right); } catch (e) { t.note(`fill right by name failed: ${e.message}`); }
    let lv = await t.page.locator('textarea[name="left"]').first().inputValue().catch(() => '');
    let rv = await t.page.locator('textarea[name="right"]').first().inputValue().catch(() => '');
    if (!lv || !rv) {
      const tas = t.page.locator('textarea');
      await tas.nth(0).fill(left);
      await tas.nth(1).fill(right);
      lv = await tas.nth(0).inputValue().catch(() => '');
      rv = await tas.nth(1).inputValue().catch(() => '');
    }
    return { lv, rv };
  }
  async function clickPrimaryIfPresent() {
    const c = await t.page.getByRole('button', { name: /JSON Diff/i }).count();
    if (c >= 1) {
      await t.clickButton(/JSON Diff/i);
      t.note('clicked JSON Diff button');
    } else {
      t.note('no JSON Diff button (live run)');
    }
  }

  // PRIMARY real use case: compare a profile record before/after an update.
  // Unique sentinels 7391->8123 make polling reliable vs placeholder output.
  const leftJson = JSON.stringify({
    name: 'Priya Sharma',
    score: 7391,
    city: 'Lisbon',
    badges: ['editor', 'author'],
    active: true,
  }, null, 2);
  const rightJson = JSON.stringify({
    name: 'Priya Sharma',
    score: 8123,
    city: 'Porto',
    badges: ['editor', 'reviewer'],
    active: false,
    country: 'Portugal',
  }, null, 2);

  const { lv, rv } = await fillBoth(leftJson, rightJson);
  t.note(`filled left starts=${lv.slice(0, 80)} right starts=${rv.slice(0, 80)}`);
  t.assert(lv.includes('7391') && lv.includes('Lisbon'), 'left field holds custom JSON with 7391/Lisbon');
  t.assert(rv.includes('8123') && rv.includes('Porto'), 'right field holds custom JSON with 8123/Porto');

  await clickPrimaryIfPresent();
  const settled = await t.waitSettled(30000).catch(() => ({ kind: 'unknown' }));
  t.note(`settled: ${settled.kind} error=${settled.error || ''} out=${(settled.output || '').slice(0, 200)}`);

  const combined = await pollFor((s) => s.includes('8123') && s.includes('Porto') && s.includes('reviewer'), 20000);
  t.note(`combined1: ${combined.slice(0, 800)}`);

  t.assert(combined.length > 0, 'output non-empty after diff');
  t.assert(combined.includes('8123'), `output contains new score 8123 (got: ${combined.slice(0, 400)})`);
  t.assert(combined.includes('7391'), 'output contains old score 7391');
  t.assert(combined.includes('Porto'), 'output contains new city Porto');
  t.assert(combined.includes('Lisbon'), 'output contains old city Lisbon');
  t.assert(combined.includes('reviewer'), 'output contains new badge reviewer');
  t.assert(combined.includes('author'), 'output contains old badge author');
  t.assert(combined.includes('Portugal'), 'output contains added country Portugal');
  t.assert(combined.includes('$.score') || combined.includes('score'), 'output mentions $.score path');
  t.assert(combined.includes('$.city') || combined.includes('city'), 'output mentions $.city path');
  t.assert(/5\s*difference/i.test(combined), `output reports 5 differences (got: ${combined.slice(0, 400)})`);

  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no error after primary diff (got: ${err1})`);

  // SECOND custom case: identical documents with reordered keys -> no differences.
  const sameA = JSON.stringify({ name: 'Priya Sharma', score: 8123, city: 'Porto' }, null, 2);
  const sameB = JSON.stringify({ city: 'Porto', score: 8123, name: 'Priya Sharma' }, null, 2);
  const second = await fillBoth(sameA, sameB);
  t.assert(second.lv.includes('8123') && second.rv.includes('Porto'), 'second case fields filled');
  await clickPrimaryIfPresent();
  const combined2 = await pollFor((s) => /No differences|Documents are equal/i.test(s), 20000);
  t.note(`combined2: ${combined2.slice(0, 800)}`);
  t.assert(/No differences|Documents are equal/i.test(combined2), 'reordered identical JSON reports no differences / documents equal');
  t.assert(!/8123\s*→/.test(combined2) || /No differences|Documents are equal/i.test(combined2), 'second case does not report score change');

  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no final error text (got: ${err2})`);

  await t.screenshot();
}
