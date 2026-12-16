export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/case converter/i.test(h), `heading mentions Case Converter: "${h}"`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `textarea[name=input] present (count=${textareaCount})`);

  const modeCount = await t.page.locator('select[name="mode"]').count();
  t.assert(modeCount > 0, `select[name=mode] present (count=${modeCount})`);

  const modeOptions = await t.page.locator('select[name="mode"] option').evaluateAll((els) => els.map((el) => el.value)).catch(() => []);
  t.note(`mode options: ${modeOptions.join(',')}`);
  t.assert(modeOptions.includes('all') && modeOptions.includes('upper') && modeOptions.includes('camel') && modeOptions.includes('snake') && modeOptions.includes('kebab'), 'mode select offers all/upper/camel/snake/kebab options');

  const btnCount = await t.page.getByRole('button', { name: 'Convert Case' }).count();
  t.assert(btnCount > 0, `primary "Convert Case" button present (count=${btnCount})`);

  const getOutput = async () => {
    const pre = t.page.locator('[data-wb-output] pre').first();
    if (await pre.count()) {
      const txt = await pre.innerText().catch(() => '');
      if (txt && txt.trim()) return txt;
    }
    return (await t.page.locator('[data-wb-output]').first().innerText().catch(() => '')) || '';
  };

  const waitForIncludes = async (needle, ms = 15000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (out.includes(needle)) return out;
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  const waitForEquals = async (expected, ms = 15000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (out.trim() === expected) return out;
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  // 1) PRIMARY custom use case (NOT the built-in sample): sentence -> all formats (default mode=all)
  const custom1 = 'the quick brown fox jumps over the lazy dog';
  await t.fill('input', custom1);
  await t.page.waitForTimeout(300);
  // Ensure "Show all formats" is selected explicitly, as a customer choosing the dropdown would
  try { await t.fill('mode', 'all'); } catch (e) { t.note(`select all failed: ${e.message}`); }
  await t.clickButton('Convert Case');
  let out1 = await waitForIncludes('theQuickBrownFoxJumpsOverTheLazyDog', 15000);
  t.note(`output1: ${out1.replace(/\n/g, ' | ')}`);
  t.assert(out1.length > 0, 'output non-empty after Convert Case (all formats)');
  t.assert(out1.includes('THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG'), 'all: UPPERCASE line correct');
  t.assert(out1.includes('the quick brown fox jumps over the lazy dog'), 'all: lowercase line correct');
  t.assert(out1.includes('The Quick Brown Fox Jumps Over The Lazy Dog'), 'all: Title Case correct');
  t.assert(out1.includes('theQuickBrownFoxJumpsOverTheLazyDog'), 'all: camelCase correct');
  t.assert(out1.includes('TheQuickBrownFoxJumpsOverTheLazyDog'), 'all: PascalCase correct');
  t.assert(out1.includes('the_quick_brown_fox_jumps_over_the_lazy_dog'), 'all: snake_case correct');
  t.assert(out1.includes('the-quick-brown-fox-jumps-over-the-lazy-dog'), 'all: kebab-case correct');
  t.assert(out1.includes('THE_QUICK_BROWN_FOX_JUMPS_OVER_THE_LAZY_DOG'), 'all: CONSTANT_CASE correct');

  // 2) Specific mode: Title-ish input -> snake_case only
  const custom2 = 'Quarterly Sales Report';
  await t.fill('input', custom2);
  await t.page.waitForTimeout(300);
  await t.fill('mode', 'snake');
  await t.clickButton('Convert Case');
  let out2 = await waitForEquals('quarterly_sales_report', 15000);
  t.note(`output2: ${JSON.stringify(out2)}`);
  t.assert(out2.trim() === 'quarterly_sales_report', `snake mode: "Quarterly Sales Report" -> quarterly_sales_report (got "${out2.trim()}")`);

  // 3) Specific mode: snake identifier -> camelCase (exercises underscore word-splitting)
  const custom3 = 'user_profile_settings_page';
  await t.fill('input', custom3);
  await t.page.waitForTimeout(300);
  await t.fill('mode', 'camel');
  await t.clickButton('Convert Case');
  let out3 = await waitForEquals('userProfileSettingsPage', 15000);
  t.note(`output3: ${JSON.stringify(out3)}`);
  t.assert(out3.trim() === 'userProfileSettingsPage', `camel mode: "user_profile_settings_page" -> userProfileSettingsPage (got "${out3.trim()}")`);

  // 4) Specific mode: upper
  const custom4 = 'hello brave new world';
  await t.fill('input', custom4);
  await t.page.waitForTimeout(300);
  await t.fill('mode', 'upper');
  await t.clickButton('Convert Case');
  let out4 = await waitForEquals('HELLO BRAVE NEW WORLD', 15000);
  t.note(`output4: ${JSON.stringify(out4)}`);
  t.assert(out4.trim() === 'HELLO BRAVE NEW WORLD', `upper mode: "hello brave new world" -> HELLO BRAVE NEW WORLD (got "${out4.trim()}")`);

  const err = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);
}
