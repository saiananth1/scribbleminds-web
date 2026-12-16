export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.assert(/Number Base Converter/i.test(h || ''), `heading is Number Base Converter: ${h}`);

  const inputCount = await t.page.locator('input[name="input"]').count();
  const selectCount = await t.page.locator('select[name="fromBase"]').count();
  const btnCount = await t.page.getByRole('button', { name: 'Convert Base' }).count();
  t.assert(inputCount > 0, 'Integer value text input present');
  t.assert(selectCount > 0, 'Input base select present');
  t.assert(btnCount > 0, 'Convert Base primary button present');
  t.note(`controls input=${inputCount} select=${selectCount} button=${btnCount}`);

  // Primary custom use case: hex DEADBEEF (a realistic developer magic number)
  // 0xDEADBEEF = 3735928559 decimal = 11011110101011011011111011101111b = 33653337357 octal
  await t.fill('fromBase', '16');
  await t.fill('input', 'DEADBEEF');
  const selVal = await t.page.locator('select[name="fromBase"]').first().inputValue().catch(() => '');
  t.assert(selVal === '16', `fromBase 16 selected before convert (got ${selVal})`);

  await t.clickButton('Convert Base');
  try {
    await t.page.waitForFunction(
      () => {
        const el = document.querySelector('[data-wb-output]');
        return !!el && el.textContent.includes('3735928559');
      },
      null,
      { timeout: 15000 }
    );
  } catch {}
  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'unknown' }));
  t.note(`first settled kind=${settled.kind}`);
  const out = await t.page.evaluate(() => (document.querySelector('[data-wb-output]')?.textContent || '').trim());
  t.note(`first output: ${out.slice(0, 600)}`);
  t.assert(out.includes('3735928559'), 'hex DEADBEEF converts to decimal 3735928559');
  t.assert(out.includes('DEADBEEF'), 'hex output DEADBEEF present (upper)');
  t.assert(out.includes('11011110101011011011111011101111'), 'binary output 11011110101011011011111011101111 correct');
  t.assert(out.includes('33653337357'), 'octal output 33653337357 correct');
  t.assert(/Binary/i.test(out) && /Octal/i.test(out) && /Decimal/i.test(out) && /Hexadecimal/i.test(out), 'all four base rows labelled in output');

  // Second custom conversion: decimal 2025, verifies base switching back to decimal
  // 2025 = 11111101001b = 3751 octal = 7E9 hex
  await t.fill('fromBase', '10');
  await t.fill('input', '2025');
  const selVal2 = await t.page.locator('select[name="fromBase"]').first().inputValue().catch(() => '');
  t.assert(selVal2 === '10', `fromBase 10 selected for second convert (got ${selVal2})`);
  await t.clickButton('Convert Base');
  try {
    await t.page.waitForFunction(
      () => {
        const el = document.querySelector('[data-wb-output]');
        return !!el && el.textContent.includes('11111101001');
      },
      null,
      { timeout: 15000 }
    );
  } catch {}
  await t.waitSettled(5000).catch(() => {});
  const out2 = await t.page.evaluate(() => (document.querySelector('[data-wb-output]')?.textContent || '').trim());
  t.note(`second output: ${out2.slice(0, 600)}`);
  t.assert(out2.includes('2025'), 'decimal 2025 output present');
  t.assert(out2.includes('11111101001'), 'decimal 2025 converts to binary 11111101001');
  t.assert(out2.includes('3751'), 'decimal 2025 converts to octal 3751');
  t.assert(out2.includes('7E9'), 'decimal 2025 converts to hex 7E9');
}
