export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/Number to English Words/i.test(h), `heading is Number to English Words: ${h}`);

  const body1 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Integer/i.test(body1), 'Integer input label present');
  t.assert(/Spell out large integers/i.test(body1), 'description mentions spelling out integers');
  t.assert((await t.page.locator('input[name="value"]').count()) >= 1, 'value number input present');
  const spellBtn = t.page.getByRole('button', { name: /Spell Number/i });
  t.assert((await spellBtn.count()) >= 1, 'Spell Number primary button present');

  async function pollFor(expectedRe, label) {
    const deadline = Date.now() + 25000;
    let output = '';
    while (Date.now() < deadline) {
      const out = await t.outputText();
      const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
      output = `${out} ${meta || ''}`.replace(/\s+/g, ' ').trim();
      if (expectedRe.test(output)) return output;
      await t.page.waitForTimeout(400);
    }
    // fallback: include body for notes on failure
    const out = await t.outputText();
    const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
    return `${out} ${meta || ''}`.replace(/\s+/g, ' ').trim();
  }

  // PRIMARY real use case (custom, not sample/default 2026):
  // Cheque/document amount 1234567
  // Expected per intToWords: One million two hundred thirty-four thousand five hundred sixty-seven
  const expected1 = 'One million two hundred thirty-four thousand five hundred sixty-seven';
  await t.fill('value', '1234567');
  const filled1 = await t.page.locator('input[name="value"]').first().inputValue().catch(() => '');
  t.assert(filled1 === '1234567', `custom cheque-amount input filled: ${filled1}`);
  t.note(`filled value: ${filled1}`);

  await t.clickButton(/Spell Number/i);
  const settled1 = await t.waitSettled(10000).catch(() => ({ kind: 'unknown' }));
  t.note(`first settled kind=${settled1.kind} output=${(settled1.output || '').slice(0, 300)}`);
  let output = await pollFor(/One million two hundred thirty-four thousand five hundred sixty-seven/i, '1234567');
  t.note(`output 1234567: ${output.slice(0, 600)}`);
  t.assert(output.includes(expected1), `output exactly contains "${expected1}"`);
  t.assert(/one million/i.test(output) && /two hundred thirty-four thousand/i.test(output) && /five hundred sixty-seven/i.test(output), 'all scale chunks correct for 1,234,567');
  t.assert(/1234567/.test(output), 'meta shows source number 1234567');
  t.assert((await t.errorText()) === '', 'no blocking form error after first spell');

  // Second custom realistic case: 475028 (e.g. invoice total in words)
  // Expected: Four hundred seventy-five thousand twenty-eight
  const expected2 = 'Four hundred seventy-five thousand twenty-eight';
  await t.fill('value', '475028');
  const filled2 = await t.page.locator('input[name="value"]').first().inputValue().catch(() => '');
  t.assert(filled2 === '475028', `second custom input filled: ${filled2}`);

  await t.clickButton(/Spell Number/i);
  await t.waitSettled(10000).catch(() => {});
  output = await pollFor(/Four hundred seventy-five thousand twenty-eight/i, '475028');
  t.note(`output 475028: ${output.slice(0, 600)}`);
  t.assert(output.includes(expected2), `output exactly contains "${expected2}"`);
  t.assert(/475028/.test(output), 'meta shows source number 475028');
  t.assert((await t.errorText()) === '', 'no blocking form error after second spell');
}
