export default async function run(t) {
  await t.goto();

  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/reading/i.test(h || ''), `heading mentions reading: ${h}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Article or script/i.test(bodyText), 'label Article or script present');
  t.assert(/Reading speed \(WPM\)/i.test(bodyText), 'label Reading speed (WPM) present');

  const hasTextarea = await t.page.locator('textarea').count();
  t.assert(hasTextarea > 0, 'textarea input present');

  const hasWpm = await t.page.locator('input[name="wpm"]').count();
  t.assert(hasWpm > 0, 'wpm number input present');

  const hasButton = await t.page.getByRole('button', { name: /Estimate Time/i }).count();
  t.assert(hasButton > 0, 'Estimate Time button present');

  // Custom realistic input with exact known word count:
  // 10-word sentence repeated 33 times = 330 words.
  // At 110 WPM => 330/110 = 3 minutes exactly => 3m 0s, ~3 min read.
  const sentence = 'ScribbleMinds editors review every draft carefully before publication online today';
  const sentenceWords = sentence.trim().split(/\s+/).length;
  t.assert(sentenceWords === 10, `custom sentence word count is 10 (got ${sentenceWords})`);
  const text = Array(33).fill(sentence).join(' ');
  const wordCount = text.trim().split(/\s+/).length;
  t.assert(wordCount === 330, `custom text word count is 330 (got ${wordCount})`);

  await t.fillFirstTextarea(text);
  // Fill WPM by field name (name="wpm")
  await t.fill('wpm', '110');

  const wpmValue = await t.page.locator('input[name="wpm"]').inputValue().catch(() => '');
  t.assert(wpmValue === '110', `wpm field set to 110 (got ${wpmValue})`);

  const textareaValue = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert((textareaValue.trim().split(/\s+/).length || 0) === 330, 'textarea holds 330 words before submit');

  await t.clickButton('Estimate Time');

  // Poll until output reflects OUR custom input (330 words / 110 WPM / 3m 0s),
  // not any placeholder/default output.
  let output = '';
  let lastBody = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    output = (typeof t.outputText === 'function' ? await t.outputText() : '').trim();
    lastBody = await t.page.locator('body').innerText().catch(() => '');
    // Output region should contain our metrics; fall back to combined text check
    const combined = `${output}\n${lastBody}`;
    if (combined.includes('330') && combined.includes('110 WPM') && combined.includes('3m 0s')) {
      output = output || combined;
      break;
    }
    const err = typeof t.errorText === 'function' ? await t.errorText() : '';
    if (err) {
      t.note(`error seen while polling: ${err}`);
      break;
    }
    await t.page.waitForTimeout(500);
  }

  const bodyAfter = await t.page.locator('body').innerText().catch(() => lastBody);
  const combinedAfter = `${output}\n${bodyAfter}`;
  t.note(`output region: ${String(output).slice(0, 600)}`);

  const errFinal = typeof t.errorText === 'function' ? await t.errorText() : '';
  t.assert(!errFinal, `no tool error (got: ${errFinal || 'none'})`);

  t.assert(combinedAfter.includes('330'), 'output shows Words = 330 for custom text');
  t.assert(combinedAfter.includes('110 WPM'), 'output shows Reading Speed 110 WPM');
  t.assert(combinedAfter.includes('3m 0s'), 'output shows Estimated Duration 3m 0s (330 words / 110 WPM)');
  t.assert(/~?3 min read at 110 WPM/i.test(combinedAfter), 'output meta shows ~3 min read at 110 WPM');
}
