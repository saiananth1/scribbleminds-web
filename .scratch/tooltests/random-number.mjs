export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/random/i.test(heading), `page heading mentions Random: "${heading.trim()}"`);

  // Controls present: min / max / count number fields + primary button
  const fieldInfo = await t.page.evaluate(() => {
    const names = [...document.querySelectorAll('[data-wb-field]')].map((el) => el.getAttribute('name'));
    const labels = [...document.querySelectorAll('.wb-field label')].map((el) => (el.textContent || '').trim());
    const runBtn = document.querySelector('[data-wb-run]');
    return { names, labels, runText: runBtn ? (runBtn.textContent || '').trim() : '' };
  });
  t.note(`fields: ${JSON.stringify(fieldInfo)}`);
  t.assert(fieldInfo.names.includes('min'), 'Minimum field (name=min) present');
  t.assert(fieldInfo.names.includes('max'), 'Maximum field (name=max) present');
  t.assert(fieldInfo.names.includes('count'), 'Quantity field (name=count) present');
  t.assert(fieldInfo.labels.some((l) => /minimum/i.test(l)), 'Minimum label visible');
  t.assert(fieldInfo.labels.some((l) => /maximum/i.test(l)), 'Maximum label visible');
  t.assert(fieldInfo.labels.some((l) => /quantity/i.test(l)), 'Quantity label visible');
  t.assert(/generate numbers/i.test(fieldInfo.runText), `primary button is "Generate Numbers": "${fieldInfo.runText}"`);

  // PRIMARY custom use case: distinctive range far from defaults (1-100, count 5)
  const MIN = 8741;
  const MAX = 8749;
  const COUNT = 4;
  await t.fill('min', String(MIN));
  await t.fill('max', String(MAX));
  await t.fill('count', String(COUNT));

  const vals = await t.page.evaluate(() => {
    const get = (n) => document.querySelector(`[name="${n}"]`)?.value ?? '';
    return { min: get('min'), max: get('max'), count: get('count') };
  });
  t.note(`filled values: ${JSON.stringify(vals)}`);
  t.assert(vals.min === String(MIN) && vals.max === String(MAX) && vals.count === String(COUNT),
    `custom values entered min=${MIN} max=${MAX} count=${COUNT}`);

  // Run the way a customer would: click primary action
  await t.clickButton(/generate numbers/i);

  // Poll until output reflects OUR custom input (avoid false-positive on auto-run default output)
  let meta = '';
  let output = '';
  let nums = [];
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const snap = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const metaEl = document.querySelector('[data-wb-meta]');
      return {
        output: out ? (out.textContent || '').trim() : '',
        meta: metaEl ? (metaEl.textContent || '').trim() : '',
      };
    });
    meta = snap.meta;
    output = snap.output;
    // numbers in the output <pre> only (output stage), not meta
    nums = (output.match(/-?\d+/g) || []).map(Number);
    const err = await t.errorText();
    if (err) { t.note(`error during poll: ${err}`); break; }
    if (meta.includes(`[${MIN}, ${MAX}]`) && nums.length === COUNT) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`meta: "${meta}" output: "${output}" nums: ${JSON.stringify(nums)}`);

  const errFinal = await t.errorText();
  t.assert(!errFinal, `no tool error shown${errFinal ? ': ' + errFinal : ''}`);
  t.assert(meta.includes(`Generated ${COUNT} integer(s) in [${MIN}, ${MAX}]`),
    `meta reports Generated ${COUNT} integer(s) in [${MIN}, ${MAX}]`);
  t.assert(output.length > 0 && !/Enter input or click Try sample/i.test(output),
    'output is real generated result, not placeholder');
  t.assert(nums.length === COUNT, `output contains exactly ${COUNT} numbers (got ${nums.length}: ${nums.join(',')})`);
  t.assert(nums.every((n) => Number.isInteger(n) && n >= MIN && n <= MAX),
    `all numbers are integers within [${MIN}, ${MAX}]`);
  // Distinctive-range guard: none of these could come from the default 1-100 auto-run
  t.assert(nums.every((n) => n >= MIN), 'numbers are >= 8741 (cannot be default 1-100 output)');
}
