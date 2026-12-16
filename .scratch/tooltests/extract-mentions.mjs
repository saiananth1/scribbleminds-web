export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading=${JSON.stringify(h)}`);
  t.assert(/extract mentions/i.test(h || ''), `heading is Extract Mentions: ${h}`);

  const body = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/collect @mentions|@mentions from posts/i.test(body), 'page describes collecting @mentions');

  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount >= 1, `input textarea present count=${textareaCount}`);

  const buttons = await t.page.getByRole('button').allInnerTexts().catch(() => []);
  t.note(`buttons=${JSON.stringify(buttons)}`);
  t.assert(buttons.some((b) => /extract mentions/i.test(b)), 'primary Extract Mentions button present');

  const custom = [
    'Hey @zelda_quinn and @marcus_dev — thanks for the launch thread!',
    '@priya.k please review the draft, and loop in @team-leads-42.',
    'cc @zelda_quinn again for visibility; no mentions lost please.',
  ].join('\n');

  // Fill by field name 'input' (registry id), falling back to first textarea.
  try {
    await t.fill('input', custom);
  } catch (_) {
    await t.fillFirstTextarea(custom);
  }
  const filled = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filled.includes('@zelda_quinn') && filled.includes('@marcus_dev'), 'custom realistic text filled into textarea');

  // Run the way a customer would: primary action button.
  let clicked = false;
  try {
    await t.clickButton(/extract mentions/i);
    clicked = true;
  } catch (e) {
    t.note(`clickButton failed: ${e.message}`);
  }
  t.assert(clicked, 'clicked primary Extract Mentions button');

  // Poll until output reflects OUR custom input (avoid placeholder false-positive).
  let out = '';
  let err = '';
  for (let i = 0; i < 30; i++) {
    out = await t.outputText();
    err = await t.errorText();
    if (err) break;
    if (out && /zelda_quinn/i.test(out)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output=${JSON.stringify(out.slice(0, 500))} error=${JSON.stringify(err)}`);
  t.assert(!err, `no tool error${err ? ': ' + err : ''}`);
  t.assert(/zelda_quinn/i.test(out), 'output contains @zelda_quinn from custom input');
  t.assert(/marcus_dev/i.test(out), 'output contains @marcus_dev from custom input');
  t.assert(/priya\.?k/i.test(out), 'output contains @priya.k from custom input');
  t.assert(/team-leads-42/i.test(out), 'output contains @team-leads-42 from custom input');
  // Mentions should appear with @ (or at least handles) and count-ish meta may say found
  t.assert(/found|mention/i.test((out || '') + ' ' + (await t.page.locator('[data-wb-meta]').textContent().catch(() => ''))), 'output indicates mentions found (meta/text)');
}
