export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/factorial calculator/i.test(heading), `heading is Factorial Calculator: ${heading}`);

  const body1 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/n \(0[–-]170\)/.test(body1), 'n (0-170) label visible');
  t.assert((await t.page.locator('input[name="value"]').count()) >= 1, 'value number input present');
  const computeBtn = t.page.getByRole('button', { name: /Compute n!/i });
  t.assert((await computeBtn.count()) >= 1, 'Compute n! primary button present');

  async function pollFor(expectedRe, label, timeoutMs = 15000) {
    const deadline = Date.now() + timeoutMs;
    let output = '';
    while (Date.now() < deadline) {
      const out = await t.outputText();
      const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
      output = `${out} ${meta || ''}`;
      if (expectedRe.test(output)) return output;
      await t.page.waitForTimeout(300);
    }
    t.note(`poll timeout for ${label}; last output: ${output.slice(0, 400)}`);
    return output;
  }

  async function runCase(n, expectedText) {
    await t.fill('value', String(n));
    const filled = await t.page.locator('input[name="value"]').first().inputValue().catch(() => '');
    t.assert(filled === String(n), `custom input filled n=${n} (got ${filled})`);
    await t.clickButton(/Compute n!/i);
    const output = await pollFor(new RegExp(expectedText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `${n}!`);
    const norm = String(output).replace(/\s+/g, ' ').trim();
    t.note(`output for ${n}: ${norm.slice(0, 500)}`);
    t.assert(norm.includes(expectedText), `output shows ${expectedText} (got: ${norm.slice(0, 300)})`);
    t.assert(norm.includes(`${n}!`), `output/meta mentions ${n}! (got: ${norm.slice(0, 200)})`);
    const err = await t.errorText();
    t.assert(!err, `no error for ${n}! (got: ${err})`);
    return norm;
  }

  // PRIMARY realistic custom case: 15! (e.g. permutations of 15 items)
  // 15! = 1307674368000 exact in JS Number
  await runCase(15, '15! = 1307674368000');

  // Second custom case to prove recalculation (not stale/default 10!):
  // 18! = 6402373705728000
  await runCase(18, '18! = 6402373705728000');

  // Boundary case: 0! = 1 by definition (allowed range 0-170)
  await runCase(0, '0! = 1');
}
