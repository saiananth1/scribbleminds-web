export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/git branch name generator/i.test(h), `heading mentions Git Branch Name Generator: ${h}`);

  const controls = await t.page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    return {
      type: !!q('input[name="type"][data-wb-field]'),
      ticket: !!q('input[name="ticket"][data-wb-field]'),
      description: !!q('textarea[name="description"][data-wb-field]'),
      runBtn: [...document.querySelectorAll('button[data-wb-run]')].some((b) => /git branch name generator/i.test(b.textContent || '')),
      sampleBtn: [...document.querySelectorAll('button')].some((b) => /try sample/i.test(b.textContent || '')),
    };
  });
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.type, 'type text field present');
  t.assert(controls.ticket, 'ticket text field present');
  t.assert(controls.description, 'description textarea present');
  t.assert(controls.runBtn, 'primary Git Branch Name Generator button present');
  t.assert(controls.sampleBtn, 'Try sample button present');

  async function pollFor(expected, ms = 25000) {
    let out = '';
    const started = Date.now();
    while (Date.now() - started < ms) {
      out = await t.outputText();
      if (out.includes(expected)) return out;
      await t.page.waitForTimeout(400);
    }
    return out;
  }

  // Primary realistic customer case: fix ticket with a sentence description.
  // Logic: [type, ticket, kebab-desc].filter(Boolean).join('/')
  const expected1 = 'fix/PAY-8842/prevent-duplicate-payment-on-checkout-retry';
  await t.fill('type', 'fix');
  await t.fill('ticket', 'PAY-8842');
  await t.fill('description', 'Prevent duplicate payment on checkout retry');
  await t.clickButton(/Git Branch Name Generator/i);

  let out1 = await pollFor(expected1);
  t.note(`output1: ${out1.slice(0, 300)}`);
  t.assert(out1.length > 0, 'output1 non-empty');
  t.assert(out1.includes(expected1), `output1 contains exact expected "${expected1}"`);
  t.assert(!out1.includes('PROJ-123'), 'output1 does not show default PROJ-123 ticket');
  t.assert(!/enter input or click try sample/i.test(out1), 'output1 is not placeholder text');

  // Second variation: feat with different ticket/description, overwriting the first.
  const expected2 = 'feat/SEARCH-19/add-keyboard-shortcut-help-dialog';
  await t.fill('type', 'feat');
  await t.fill('ticket', 'SEARCH-19');
  await t.fill('description', 'Add keyboard shortcut help dialog');
  await t.clickButton(/Git Branch Name Generator/i);

  let out2 = await pollFor(expected2);
  t.note(`output2: ${out2.slice(0, 300)}`);
  t.assert(out2.includes(expected2), `output2 contains exact expected "${expected2}"`);
  t.assert(!out2.includes('PAY-8842'), 'output2 no longer shows first ticket PAY-8842');
  t.assert(!out2.includes('prevent-duplicate-payment'), 'output2 no longer shows first description');

  const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  t.note(`meta: ${(meta || '').trim()}`);
  t.assert(/branch name generated/i.test(meta || ''), 'meta confirms Branch name generated');

  const err = await t.errorText().catch(() => '');
  t.note(`errorText: ${err || '(none)'}`);
  t.assert(!err, 'no tool error shown');
}
