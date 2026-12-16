export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/GCD\s*&\s*LCM/i.test(heading), `heading mentions GCD & LCM: "${heading.trim()}"`);

  // Controls present: Integer A / B number inputs and primary action
  const aCount = await t.page.locator('input[name="a"]').count();
  const bCount = await t.page.locator('input[name="b"]').count();
  t.assert(aCount > 0, 'Integer A input (name=a) present');
  t.assert(bCount > 0, 'Integer B input (name=b) present');

  const labelsText = await t.page.evaluate(() => document.body.innerText.slice(0, 6000)).catch(() => '');
  t.assert(/Integer A/.test(labelsText), 'label Integer A visible');
  t.assert(/Integer B/.test(labelsText), 'label Integer B visible');
  t.assert(/Compute GCD/.test(labelsText), 'primary action "Compute GCD & LCM" visible on page');

  async function bodyText() {
    return t.page.evaluate(() => document.body.innerText).catch(() => '');
  }

  async function waitForOutput(marker, timeoutMs = 12000) {
    const start = Date.now();
    let text = '';
    while (Date.now() - start < timeoutMs) {
      text = await bodyText();
      if (text.includes(marker)) return text;
      const err = typeof t.errorText === 'function' ? await t.errorText() : '';
      if (err && !text.includes(marker)) {
        // keep waiting a bit in case output appears after error clears, but record
        t.note(`errorText seen while waiting for ${marker}: ${err}`);
      }
      await t.page.waitForTimeout(400);
    }
    return text;
  }

  // PRIMARY real use case with OWN realistic inputs (not defaults 48/18, not Try sample):
  // A=72, B=108  => GCD=36, LCM=216, simplified fraction 2 / 3
  await t.fill('a', '72');
  await t.fill('b', '108');
  const aVal = await t.page.locator('input[name="a"]').first().inputValue().catch(() => '');
  const bVal = await t.page.locator('input[name="b"]').first().inputValue().catch(() => '');
  t.assert(String(aVal) === '72', `Integer A filled with 72 (got "${aVal}")`);
  t.assert(String(bVal) === '108', `Integer B filled with 108 (got "${bVal}")`);

  await t.clickButton(/Compute GCD/);
  await t.waitSettled(8000).catch(() => {});
  let text = await waitForOutput('216');
  t.note(`after 72/108 body excerpt: ${text.slice(text.indexOf('GCD')).slice(0, 400).replace(/\s+/g, ' ')}`);

  t.assert(text.includes('36'), 'output for 72 & 108 contains GCD value 36');
  t.assert(text.includes('216'), 'output for 72 & 108 contains LCM value 216');
  t.assert(/GCD/.test(text) && /LCM/.test(text), 'output mentions both GCD and LCM labels');
  // Simplified fraction 2 / 3 (allow spacing variants)
  t.assert(/2\s*\/\s*3/.test(text), 'output contains simplified fraction 2 / 3 for 72/108');

  // The dedicated output region, if present, should also carry the result
  let outText = '';
  if (typeof t.outputText === 'function') outText = await t.outputText();
  t.note(`data-wb-output: ${(outText || '').slice(0, 400).replace(/\s+/g, ' ')}`);
  if (outText) {
    t.assert(outText.includes('36') && outText.includes('216'), 'data-wb-output contains 36 and 216');
  }

  // SECOND custom pair to prove it recomputes (not a static/default answer):
  // A=56, B=84 => GCD=28, LCM=168, simplified 2 / 3
  await t.fill('a', '56');
  await t.fill('b', '84');
  await t.clickButton(/Compute GCD/);
  await t.waitSettled(8000).catch(() => {});
  text = await waitForOutput('168');
  t.note(`after 56/84 excerpt: ${text.slice(text.indexOf('GCD')).slice(0, 400).replace(/\s+/g, ' ')}`);
  t.assert(text.includes('28'), 'output for 56 & 84 contains GCD value 28');
  t.assert(text.includes('168'), 'output for 56 & 84 contains LCM value 168');

  const err = typeof t.errorText === 'function' ? await t.errorText() : '';
  t.assert(!err, `no tool error after valid inputs (error="${err}")`);
}
