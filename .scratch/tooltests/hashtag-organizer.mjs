export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/hashtag/i.test(heading), `page heading mentions Hashtag: ${heading.trim()}`);

  const bodyText = await t.page.locator('body').innerText();
  t.assert(/Keywords or hashtags/i.test(bodyText), 'labelled textarea control "Keywords or hashtags" present');
  t.assert(/Organize Hashtags/i.test(bodyText), 'primary "Organize Hashtags" button present');

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, 'textarea[name=input] present');

  // Custom realistic messy input (NOT just Try sample):
  // - bare words without #, existing # tags, a double ##, case-variant duplicates
  // Processor: prefix #, preserve first-seen casing, dedupe case-insensitively.
  const custom = 'GoldenHour, #streetphotography, urbanExploration, #GoldenHour, #NightMarket, streetphotography, ##HiddenGems, CityLights2026';
  const expected = '#GoldenHour #streetphotography #urbanExploration #NightMarket #HiddenGems #CityLights2026';

  await t.fill('input', custom);
  t.note(`filled custom input: ${custom}`);

  // Run the way a customer would: click the primary action button.
  await t.clickButton('Organize Hashtags');

  // waitSettled can return early on the placeholder, so also poll for the expected output.
  const settled = await t.waitSettled(15000);
  t.note(`waitSettled: ${settled.kind} ${settled.error || ''}`);

  let output = '';
  try {
    await t.page.waitForFunction(
      (exp) => {
        const el = document.querySelector('[data-wb-output]');
        return el && (el.textContent || '').includes(exp);
      },
      expected,
      { timeout: 15000 },
    );
  } catch (e) {
    t.note(`waitForFunction expected output timed out: ${String(e).slice(0, 200)}`);
  }
  await t.page.waitForTimeout(400);
  output = await t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    return out ? (out.textContent || '').trim() : '';
  });
  t.note(`output: ${output}`);

  t.assert(output === expected, `output exactly equals expected deduplicated hashtags: ${expected}`);
  t.assert(output.includes('#CityLights2026'), 'output contains #CityLights2026 (bare word prefixed)');
  t.assert(output.includes('#HiddenGems'), 'output contains #HiddenGems (double ## normalized to single #)');
  t.assert((output.match(/#GoldenHour/gi) || []).length === 1, '#GoldenHour appears exactly once (case-insensitive dedupe)');
  t.assert((output.match(/#streetphotography/gi) || []).length === 1, '#streetphotography appears exactly once (bare duplicate removed)');

  const meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
  t.note(`meta: ${(meta || '').trim()}`);
  t.assert(/6 unique hashtag/.test(meta || ''), `meta reports 6 unique hashtags: ${(meta || '').trim()}`);

  const err = await t.errorText();
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
}
