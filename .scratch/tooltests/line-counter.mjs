export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/line counter/i.test(h), `heading is Line Counter: "${h}"`);

  const textareaCount = await t.page.locator('textarea').count().catch(() => 0);
  t.assert(textareaCount > 0, `textarea input present (count=${textareaCount})`);

  // Primary action button from registry is named "Line Counter"
  const btnCount = await t.page.getByRole('button', { name: /line counter/i }).count().catch(() => 0);
  t.note(`Line Counter button count=${btnCount}`);
  t.assert(btnCount > 0, 'primary "Line Counter" action button present');

  const sampleBtn = await t.page.getByRole('button', { name: 'Try sample' }).count().catch(() => 0);
  t.note(`Try sample button count=${sampleBtn}`);

  async function bodyNorm() {
    const out = await t.outputText().catch(() => '');
    const body = await t.page.locator('body').innerText().catch(() => '');
    // Prefer wb-output if it contains the table labels, else body
    const src = /Total lines/i.test(out) ? out : body;
    return { norm: src.replace(/\s+/g, ' ').trim(), out, body: body.replace(/\s+/g, ' ').trim() };
  }

  async function pollFor(predicate, label, timeoutMs = 20000) {
    const start = Date.now();
    let last = '';
    while (Date.now() - start < timeoutMs) {
      const { norm } = await bodyNorm();
      last = norm;
      if (predicate(norm)) return { ok: true, text: norm };
      // also check for error
      const err = await t.errorText().catch(() => '');
      if (err) { t.note(`error seen while polling ${label}: ${err}`); break; }
      await t.page.waitForTimeout(500);
    }
    t.note(`poll timeout for ${label}; last text slice: ${last.slice(0, 600)}`);
    return { ok: false, text: last };
  }

  async function fillCustom(value) {
    // fill by field name "input" first, fallback to first textarea
    try {
      await t.fill('input', value);
    } catch (e) {
      t.note(`fill('input') failed (${String(e).slice(0,120)}), falling back to fillFirstTextarea`);
      await t.fillFirstTextarea(value);
    }
    // verify textarea actually holds our custom text (guards against placeholder)
    await t.page.waitForTimeout(300);
    const val = await t.page.locator('textarea').first().inputValue().catch(() => '');
    t.assert(val === value, `textarea holds custom input (len=${val.length}, expected ${value.length})`);
  }

  // ---- 1) Sample sanity (optional, not sufficient alone) ----
  if (sampleBtn > 0) {
    const had = await t.clickSample();
    t.assert(had, 'clicked Try sample');
    if (had) {
      // sample: 3 total, 2 non-empty, 1 empty, longest 57
      try { await t.clickButton(/line counter/i); } catch (e) { t.note(`sample run click failed: ${e}`); }
      const r = await pollFor((s) => /Total lines\s*3(?!\d)/.test(s) && /Longest line \(chars\)\s*57(?!\d)/.test(s), 'sample');
      t.assert(r.ok, 'sample output: Total lines 3 and Longest line 57');
      if (r.ok) {
        t.assert(/Non-empty lines\s*2(?!\d)/.test(r.text), 'sample output: Non-empty lines 2');
        t.assert(/Empty lines\s*1(?!\d)/.test(r.text), 'sample output: Empty lines 1');
      }
    }
  }

  // ---- 2) PRIMARY custom case: 5 lines, 3 non-empty, 2 empty, longest 34 ----
  const custom1 = 'Alpha line one\n\n\nBeta line two is longer than alpha\nGamma';
  // lines: "Alpha line one"(14), ""(0), ""(0), "Beta line two is longer than alpha"(34), "Gamma"(5)
  t.assert(custom1.split('\n').length === 5, 'custom1 fixture sanity: 5 split lines');
  t.assert(Math.max(...custom1.split('\n').map(l => l.length)) === 34, 'custom1 fixture sanity: longest 34');

  await fillCustom(custom1);
  await t.clickButton(/line counter/i);
  const r1 = await pollFor(
    (s) => /Total lines\s*5(?!\d)/.test(s) && /Longest line \(chars\)\s*34(?!\d)/.test(s),
    'custom1 5-line'
  );
  t.assert(r1.ok, 'custom1 output reflects MY input: Total lines 5 and Longest line (chars) 34');
  if (r1.ok) {
    t.assert(/Non-empty lines\s*3(?!\d)/.test(r1.text), 'custom1 output: Non-empty lines 3');
    t.assert(/Empty lines\s*2(?!\d)/.test(r1.text), 'custom1 output: Empty lines 2');
  } else {
    const err = await t.errorText().catch(() => '');
    t.assert(false, `custom1 failed${err ? ' error: ' + err : ''}; saw: ${r1.text.slice(0,400)}`);
  }

  // ---- 3) Second custom case: single line, longest 42 ----
  const custom2 = 'Only one line here for QA testing purposes';
  t.assert(custom2.length === 42, 'custom2 fixture sanity: length 42');
  await fillCustom(custom2);
  await t.clickButton(/line counter/i);
  const r2 = await pollFor(
    (s) => /Total lines\s*1(?!\d)/.test(s) && /Longest line \(chars\)\s*42(?!\d)/.test(s),
    'custom2 single-line'
  );
  t.assert(r2.ok, 'custom2 output reflects MY input: Total lines 1 and Longest line (chars) 42');
  if (r2.ok) {
    t.assert(/Non-empty lines\s*1(?!\d)/.test(r2.text), 'custom2 output: Non-empty lines 1');
    t.assert(/Empty lines\s*0(?!\d)/.test(r2.text), 'custom2 output: Empty lines 0');
  } else {
    const err = await t.errorText().catch(() => '');
    t.assert(false, `custom2 failed${err ? ' error: ' + err : ''}; saw: ${r2.text.slice(0,400)}`);
  }

  const finalErr = await t.errorText().catch(() => '');
  t.assert(!finalErr, `no final tool error${finalErr ? ': ' + finalErr : ''}`);
  const settled = await t.waitSettled(3000).catch(() => ({ kind: 'unknown' }));
  t.note(`final settled kind=${settled.kind}`);
}
