export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/conventional commit/i.test(h), `heading mentions Conventional Commit: ${h}`);

  const hasType = await t.page.locator('select[name="type"]').count();
  const hasScope = await t.page.locator('input[name="scope"]').count();
  const hasSubject = await t.page.locator('input[name="subject"]').count();
  const hasBreaking = await t.page.locator('input[name="breaking"][type="checkbox"]').count();
  t.assert(hasType > 0, 'commit type select present');
  t.assert(hasScope > 0, 'scope input present');
  t.assert(hasSubject > 0, 'subject input present');
  t.assert(hasBreaking > 0, 'breaking checkbox present');

  const formatBtn = t.page.getByRole('button', { name: /format commit/i });
  t.assert((await formatBtn.count()) > 0, 'Format Commit button present');

  // Primary custom case: breaking, scoped fix
  const expected1 = 'fix(checkout)!: prevent duplicate payment on retry';
  await t.fill('type', 'fix');
  await t.fill('scope', 'checkout');
  await t.fill('subject', 'prevent duplicate payment on retry');
  await t.page.locator('input[name="breaking"]').check();
  t.note('filled fix/checkout/prevent duplicate payment on retry, breaking checked');
  await t.clickButton(/format commit/i);

  let out = '';
  for (let i = 0; i < 40; i++) {
    out = await t.outputText();
    if (out.includes(expected1)) break;
    // fallback: body text may hold result if outputText selector is sparse
    if (!out.includes(expected1)) {
      const body = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
      if (body.includes(expected1) && i > 2) { out = (out + ' BODY:' + expected1); break; }
    }
    await t.page.waitForTimeout(500);
  }
  t.note(`output1: ${out.slice(0, 300)}`);
  t.assert(out.includes(expected1), `output contains exact expected "${expected1}"`);
  t.assert(!out.includes('add offline image'), 'output is not the default/placeholder subject');

  // Second variation: feat, no scope, no breaking
  const expected2 = 'feat: add keyboard shortcut help dialog';
  await t.fill('type', 'feat');
  await t.fill('scope', '');
  await t.fill('subject', 'add keyboard shortcut help dialog');
  await t.page.locator('input[name="breaking"]').uncheck();
  await t.clickButton(/format commit/i);

  let out2 = '';
  for (let i = 0; i < 40; i++) {
    out2 = await t.outputText();
    if (out2.includes(expected2)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output2: ${out2.slice(0, 300)}`);
  t.assert(out2.includes(expected2), `second output contains exact expected "${expected2}" (no scope/breaking)`);
}
