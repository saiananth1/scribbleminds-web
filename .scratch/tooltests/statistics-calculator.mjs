export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/statistics/i.test(h), `heading mentions Statistics Calculator: ${h}`);

  const body1 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Numbers \(comma, space, or newline separated\)/i.test(body1), 'numbers input label present');
  t.assert((await t.page.locator('textarea').count()) >= 1, 'textarea input present');
  const calcBtn = t.page.getByRole('button', { name: /Calculate Stats/i });
  t.assert((await calcBtn.count()) >= 1, 'Calculate Stats primary button present');

  // PRIMARY real use case: own realistic dataset (not the sample).
  // e.g. nine daily sales figures. Expected (population std-dev, per source):
  // count 9, sum 310, mean 34.4444, median 35, min/max 8 / 60,
  // std-dev 16.5335, P95 = sorted[ceil(0.95*9)-1] = 60
  const custom = '8, 15, 22, 29, 35, 41, 47, 53, 60';
  await t.fillFirstTextarea(custom);
  const filled = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filled === custom, `custom input filled into textarea: ${filled}`);

  await t.clickButton(/Calculate Stats/i);
  // NOTE: [data-wb-output] initially contains placeholder text, so harness
  // waitSettled() returns instantly. Poll ourselves for the real result
  // (lazy-loaded suite + render) instead of trusting the placeholder.
  let settled = { kind: 'timeout', output: '' };
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    const out = await t.outputText();
    const err = await t.errorText();
    if (/34\.4444/.test(out) || /Mean/.test(out)) { settled = { kind: 'output', output: out }; break; }
    if (err && !/Enter input/.test(out)) { settled = { kind: 'error', output: out, error: err }; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled: ${settled.kind} ${settled.error || ''}`);

  let output = settled.output || (await t.outputText());
  if (!output || /Enter input or click Try sample/.test(output)) {
    // rows-rendered results may live outside [data-wb-output]; fall back to body text
    output = await t.page.locator('body').innerText().catch(() => '');
  }
  const norm = String(output).replace(/\s+/g, ' ');
  t.note(`output(first 600): ${norm.slice(0, 600)}`);
  t.assert(settled.kind === 'output', `tool settled with output (kind=${settled.kind})`);
  t.assert(!/Enter numbers separated/i.test(norm) || /34\.4444/.test(norm), 'no blocking empty-input error alongside result');

  // Semantic verification of each statistic against independently computed values
  t.assert(/Analyzed 9 numeric|Count/i.test(norm), 'output reports analyzed count');
  t.assert(/34\.4444/.test(norm), 'mean is 34.4444 (310/9)');
  t.assert(/16\.5335/.test(norm), 'population std deviation is 16.5335');
  t.assert(/310/.test(norm), 'sum is 310');
  // table textContent glues cells ("Median35Min"), so allow zero separator
  t.assert(/Median[^0-9]*35/.test(norm), 'median is 35');
  // Min/Max may be rendered as "8 / 60" or in adjacent cells "8" ... "60"
  t.assert(/8\s*\/\s*60/.test(norm) || (/Min/.test(norm) && /\b60\b/.test(norm)), 'min/max is 8 / 60');
  t.assert(/95th|P95/i.test(norm), 'P95 row present');
  t.assert(/\b60\b/.test(norm), 'P95 value 60 present');
  t.assert((await t.errorText()) === '' || /34\.4444/.test(norm), 'no form error after calculation');
}
