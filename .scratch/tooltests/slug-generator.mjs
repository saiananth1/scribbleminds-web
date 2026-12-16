export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/slug generator/i.test(h), `heading mentions Slug Generator: "${h}"`);

  const textareaCount = await t.page.locator('textarea[name="input"], input[name="input"]').count();
  t.assert(textareaCount > 0, `input field [name=input] present (count=${textareaCount})`);

  const sepInfo = await t.page.evaluate(() => {
    const sel = document.querySelector('select[name="separator"]');
    if (!sel) return null;
    return { value: sel.value, options: [...sel.options].map((o) => o.value) };
  }).catch(() => null);
  t.note(`separator: ${JSON.stringify(sepInfo)}`);
  t.assert(!!sepInfo, 'separator select[name=separator] present');
  t.assert(!!sepInfo && sepInfo.options.includes('-') && sepInfo.options.includes('_'), `separator offers '-' and '_' (got: ${sepInfo ? sepInfo.options.join(',') : 'none'})`);
  t.assert(!!sepInfo && sepInfo.value === '-', `separator defaults to hyphen (got: ${sepInfo ? sepInfo.value : 'none'})`);

  const btnCount = await t.page.getByRole('button', { name: 'Generate Slug' }).count();
  t.assert(btnCount > 0, `primary "Generate Slug" button present (count=${btnCount})`);

  const bodyBefore = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Title or text/i.test(bodyBefore), 'label "Title or text" visible');
  t.assert(/Separator/i.test(bodyBefore), 'label "Separator" visible');

  const getOutput = async () => {
    const pre = t.page.locator('[data-wb-output] pre').first();
    if (await pre.count()) {
      const txt = await pre.innerText().catch(() => '');
      if (txt && txt.trim()) return txt.trim();
    }
    const out = await t.page.locator('[data-wb-output]').first().innerText().catch(() => '');
    return (out || '').trim();
  };

  const waitForEquals = async (expected, ms = 15000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (out === expected) return out;
      const err = await t.errorText().catch(() => '');
      if (err && Date.now() - start > 2000) { t.note(`error while waiting for ${expected}: ${err}`); break; }
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  // 1) PRIMARY custom use case: accented blog title with punctuation, hyphen separator (default)
  // Café -> cafe, Résumé -> resume, colon/! removed, spaces/colons collapsed to single '-'
  const custom1 = 'Café Résumé Tips: 10 Ways to Stand Out!';
  const expected1 = 'cafe-resume-tips-10-ways-to-stand-out';
  await t.fill('input', custom1);
  await t.page.waitForTimeout(300);
  try { await t.fill('separator', '-'); } catch (e) { t.note(`select separator '-' failed: ${e.message}`); }
  await t.clickButton('Generate Slug');
  let out1 = await waitForEquals(expected1, 15000);
  t.note(`output1: ${JSON.stringify(out1)}`);
  t.assert(out1 === expected1, `hyphen: "${custom1}" -> ${expected1} (got "${out1}")`);
  t.assert(!/\s/.test(out1) && !/[A-Z]/.test(out1) && !/[éèà]/.test(out1), 'output1 is lowercase, no spaces, accents stripped');
  t.assert(!out1.startsWith('-') && !out1.endsWith('-'), 'output1 has no leading/trailing separator');

  // 2) Underscore separator with ampersand and em dash
  const custom2 = 'Pricing & Plans — Updated for 2026';
  const expected2 = 'pricing_plans_updated_for_2026';
  await t.fill('input', custom2);
  await t.page.waitForTimeout(300);
  await t.fill('separator', '_');
  await t.clickButton('Generate Slug');
  let out2 = await waitForEquals(expected2, 15000);
  t.note(`output2: ${JSON.stringify(out2)}`);
  t.assert(out2 === expected2, `underscore: "${custom2}" -> ${expected2} (got "${out2}")`);
  t.assert(out2.includes('_') && !out2.includes('-') && !out2.includes('&'), 'output2 uses underscores only, & removed');

  // 3) Leading/trailing punctuation and repeated spaces/number - collapses and trims
  const custom3 = '  ---My   First Blog Post!!! 2026---  ';
  const expected3 = 'my-first-blog-post-2026';
  await t.fill('input', custom3);
  await t.page.waitForTimeout(300);
  await t.fill('separator', '-');
  await t.clickButton('Generate Slug');
  let out3 = await waitForEquals(expected3, 15000);
  t.note(`output3: ${JSON.stringify(out3)}`);
  t.assert(out3 === expected3, `trim/collapse: "${custom3.trim()}" -> ${expected3} (got "${out3}")`);

  const err = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);
}
