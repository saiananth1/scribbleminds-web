export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/social post character counter/i.test(heading), `correct H1 heading: ${heading}`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, 'Draft social post textarea (name=input) present');

  const checkBtnCount = await t.page.getByRole('button', { name: /check limits/i }).count();
  t.assert(checkBtnCount > 0, 'Check Limits primary button present');

  // Label check (customer-visible control identification)
  const bodyBefore = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/draft social post/i.test(bodyBefore), 'visible "Draft social post" label present');

  // Custom realistic input — NOT the Try Sample text
  const customText = 'Excited to share our Scribbleminds launch! 240+ offline tools, zero uploads. #buildinpublic #privacyfirst';
  const len = customText.length;
  const words = customText.trim() ? customText.trim().split(/\s+/).length : 0;
  const xRemaining = 280 - len;
  const blueskyRemaining = 300 - len;
  const youtubeRemaining = 100 - len;
  t.note(`custom len=${len} words=${words} Xremaining=${xRemaining}`);

  await t.fill('input', customText);
  const filledValue = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filledValue === customText, 'textarea accepted custom realistic post text');

  // Run the way a customer would
  await t.clickButton(/check limits/i);

  // waitSettled returns early on the placeholder text, so poll for the REAL result
  let settledKind = 'timeout';
  let polledBody = '';
  let polledOut = '';
  for (let i = 0; i < 40; i++) {
    await t.page.waitForTimeout(500);
    polledOut = await t.outputText().catch(() => '');
    polledBody = await t.page.locator('body').innerText().catch(() => '');
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { settledKind = 'error'; break; }
    if (polledBody.includes(`${len} character(s)`) || polledBody.includes('X / Twitter Post')) { settledKind = 'output'; break; }
  }
  const settled = { kind: settledKind, output: polledOut };
  t.note(`settled kind=${settled.kind} output=${(settled.output || '').slice(0, 600)}`);
  t.assert(settled.kind !== 'error', `no tool error (kind=${settled.kind})`);
  t.assert(settled.kind === 'output', 'tool produced output after Check Limits');

  const outText = settled.output || (await t.outputText().catch(() => ''));
  const bodyAfter = polledBody || (await t.page.locator('body').innerText().catch(() => ''));
  const combined = `${outText}\n${bodyAfter}`;
  t.note(`combined excerpt: ${combined.slice(0, 1200)}`);

  // Semantic verification against source logic:
  // meta = `${len} character(s) · ${words} word(s)`
  // rows include X/Twitter 280, Bluesky 300, YouTube 100 with remaining = cap - len
  t.assert(combined.includes(`${len} character(s)`), `output shows correct character count ${len}`);
  t.assert(combined.includes(`${words} word(s)`), `output shows correct word count ${words}`);
  t.assert(combined.includes('X / Twitter Post'), 'output lists X / Twitter Post row');
  t.assert(combined.includes('280'), 'output lists X limit 280');
  t.assert(String(xRemaining) && combined.includes(String(xRemaining)), `output shows X remaining ${xRemaining} (280-${len})`);
  t.assert(combined.includes('Bluesky Post'), 'output lists Bluesky Post row');
  t.assert(combined.includes(String(blueskyRemaining)), `output shows Bluesky remaining ${blueskyRemaining} (300-${len})`);
  t.assert(combined.includes('YouTube Title'), 'output lists YouTube Title row');
  t.assert(combined.includes(String(youtubeRemaining)), `output shows YouTube remaining ${youtubeRemaining} (100-${len})`);
  t.assert(combined.includes('Instagram Caption'), 'output lists Instagram Caption row');
  t.assert(combined.includes('LinkedIn Post'), 'output lists LinkedIn Post row');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no error banner shown (err="${err}")`);
}
