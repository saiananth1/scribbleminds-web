export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/Amount in Words/i.test(h), `heading is Amount in Words: ${h}`);

  const body1 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Cheque Writer/i.test(body1) || /amount/i.test(body1), 'page mentions cheque writer / amount');
  t.assert((await t.page.locator('input[name="amount"]').count()) >= 1, 'amount number input present');
  t.assert((await t.page.locator('input[name="currency"]').count()) >= 1, 'currency text input present');
  const actionBtn = t.page.getByRole('button', { name: /Amount in Words/i });
  t.assert((await actionBtn.count()) >= 1, 'Amount in Words primary button present');

  async function pollFor(expectedRe) {
    const deadline = Date.now() + 25000;
    let combined = '';
    while (Date.now() < deadline) {
      const out = await t.outputText().catch(() => '');
      const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
      combined = `${out} ${meta || ''}`.replace(/\s+/g, ' ').trim();
      if (expectedRe.test(combined)) return combined;
      await t.page.waitForTimeout(400);
    }
    // fallback for diagnostics: body (also catches textarea-value output)
    const body = await t.page.locator('body').innerText().catch(() => '');
    return `${combined} |BODY| ${body.replace(/\s+/g, ' ').slice(0, 1500)}`;
  }

  // PRIMARY real use case (custom, not default 1234.56 dollars):
  // Cheque written for £3,250.75 -> Three thousand two hundred fifty pounds and seventy-five cents only
  const expected = 'Three thousand two hundred fifty pounds and seventy-five cents only';
  await t.fill('amount', '3250.75');
  await t.fill('currency', 'pounds');
  const filledAmount = await t.page.locator('input[name="amount"]').first().inputValue().catch(() => '');
  const filledCurrency = await t.page.locator('input[name="currency"]').first().inputValue().catch(() => '');
  t.assert(filledAmount === '3250.75', `custom amount filled: ${filledAmount}`);
  t.assert(filledCurrency === 'pounds', `custom currency filled: ${filledCurrency}`);
  t.note(`filled amount=${filledAmount} currency=${filledCurrency}`);

  await t.clickButton(/Amount in Words \(Cheque Writer\)/i);
  await t.waitSettled(10000).catch(() => {});
  const output = await pollFor(/three thousand two hundred fifty pounds and seventy-five cents only/i);
  t.note(`output: ${output.slice(0, 800)}`);
  t.assert(output.toLowerCase().includes(expected.toLowerCase()), `output contains exactly "${expected}"`);
  t.assert(/three thousand/i.test(output), 'thousands chunk correct (three thousand)');
  t.assert(/two hundred fifty/i.test(output), 'hundreds chunk correct (two hundred fifty)');
  t.assert(/pounds/.test(output), 'custom currency "pounds" present (not default dollars)');
  t.assert(/seventy-five cents/.test(output), 'cents chunk correct (seventy-five cents)');
  t.assert(/only/.test(output), 'cheque suffix "only" present');
  t.assert((await t.errorText()) === '', 'no blocking form error');
}
