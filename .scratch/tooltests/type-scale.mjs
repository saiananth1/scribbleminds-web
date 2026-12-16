export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/Type Scale/i.test(h || ''), `heading mentions Type Scale: ${h}`);

  // Controls present as a customer would see them
  const baseLoc = t.page.locator('input[name="base"], textarea[name="base"], select[name="base"]').first();
  const ratioLoc = t.page.locator('select[name="ratio"], input[name="ratio"]').first();
  const baseCount = await baseLoc.count();
  const ratioCount = await ratioLoc.count();
  t.assert(baseCount > 0, 'Base font size control present (name=base)');
  t.assert(ratioCount > 0, 'Scale ratio control present (name=ratio)');

  const btnCount = await t.page.getByRole('button', { name: /Generate Scale/i }).count();
  t.assert(btnCount > 0, 'Primary action button "Generate Scale" present');

  const bodyBefore = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Base font size/i.test(bodyBefore), 'Page labels Base font size control');
  t.assert(/Scale ratio/i.test(bodyBefore), 'Page labels Scale ratio control');

  // PRIMARY real use case: custom realistic typography scale
  // Base 18px (slightly larger editorial body text) + 1.333 Perfect Fourth ratio
  // (distinct from defaults 16px / 1.25, so results prove custom input was used)
  await t.fill('base', '18');
  await t.fill('ratio', '1.333');

  const baseVal = await t.page.locator('[name="base"]').first().inputValue().catch(() => '');
  const ratioVal = await t.page.locator('[name="ratio"]').first().inputValue().catch(() => '');
  t.note(`filled base=${baseVal} ratio=${ratioVal}`);
  t.assert(baseVal === '18', `base input holds custom 18 (got ${baseVal})`);
  t.assert(ratioVal === '1.333', `ratio select holds custom 1.333 (got ${ratioVal})`);

  // Run the tool the way a customer would
  await t.clickButton(/Generate Scale/i);
  await t.page.waitForTimeout(800);

  const settled = await t.waitSettled(15000);
  t.note(`settled: ${settled.kind} ${settled.error || ''}`);

  let output = await t.outputText();
  if (!output) {
    // Fallback: workbench rows may render outside [data-wb-output]
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '') : document.body.innerText || '';
    }).catch(() => '');
  }
  const err = await t.errorText();
  t.note(`output(first 800): ${(output || '').slice(0, 800)}`);
  t.note(`errorText: ${err}`);

  t.assert(settled.kind === 'output' || (output || '').length > 10, 'tool produced output after Generate Scale');
  t.assert(!err || !/error/i.test(err), `no tool error shown (got: ${err})`);

  // Semantic verification for base=18, ratio=1.333:
  // px = 18 * 1.333^(idx-2), rem = px/16
  // xs 10.13px 0.633rem | sm 13.50px 0.844rem | base 18.00px 1.125rem
  // lg 23.99px 1.500rem | xl 31.98px 1.999rem | 2xl 42.63px 2.665rem
  // 3xl 56.83px 3.552rem | 4xl 75.76px 4.735rem
  const out = output || '';
  t.assert(out.includes('18.00px'), 'output contains base step 18.00px');
  t.assert(out.includes('1.125rem'), 'output contains base step 1.125rem');
  t.assert(out.includes('10.13px') && out.includes('0.633rem'), 'output contains xs 10.13px / 0.633rem');
  t.assert(out.includes('23.99px') && out.includes('1.500rem'), 'output contains lg 23.99px / 1.500rem');
  t.assert(out.includes('31.98px'), 'output contains xl 31.98px');
  t.assert(out.includes('75.76px') && out.includes('4.735rem'), 'output contains 4xl 75.76px / 4.735rem (proves 1.333 ratio, not default)');
  t.assert(/xs/i.test(out) && /4xl/i.test(out), 'output lists scale steps xs..4xl');

  // This tool returns a table (no file download expected); capture downloads if any appear
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  const dls = await t.saveDownloads();
  t.note(`downloadLinkClicked=${dlClicked} downloads=${JSON.stringify(dls)}`);
  if (dls.length) {
    t.assert(dls.every((d) => d.bytes > 0), 'any download captured is non-empty');
  }
}
