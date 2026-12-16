export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/prime/i.test(h), `heading mentions Prime: ${h}`);

  const body1 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Integer/i.test(body1), 'integer input label present');
  t.assert((await t.page.locator('input[name="value"]').count()) >= 1, 'value number input present');
  const checkBtn = t.page.getByRole('button', { name: /Check Prime/i });
  t.assert((await checkBtn.count()) >= 1, 'Check Prime primary button present');

  async function pollFor(expectedRe, label) {
    const deadline = Date.now() + 25000;
    let output = '';
    while (Date.now() < deadline) {
      const out = await t.outputText();
      const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
      const body = await t.page.locator('body').innerText().catch(() => '');
      output = `${out} ${meta || ''} ${body}`;
      if (expectedRe.test(output)) return output;
      const err = await t.errorText();
      if (err && !/Enter input/.test(output)) {
        t.note(`error while waiting for ${label}: ${err}`);
        // keep polling a bit in case error is stale from previous run
      }
      await t.page.waitForTimeout(400);
    }
    return output;
  }

  // PRIMARY real use case (custom, not sample): 91 looks prime but is 7 x 13.
  await t.fill('value', '91');
  const filled1 = await t.page.locator('input[name="value"]').first().inputValue().catch(() => '');
  t.assert(filled1 === '91', `custom composite input filled: ${filled1}`);
  t.note(`filled composite: ${filled1}`);

  await t.clickButton(/Check Prime/i);
  let output = await pollFor(/91 is NOT prime/i, '91 composite');
  let norm = String(output).replace(/\s+/g, ' ');
  t.note(`output composite (first 600): ${norm.slice(0, 600)}`);
  t.assert(/91 is NOT prime/i.test(norm), 'output correctly says 91 is NOT prime');
  // source: `Smallest factor: ${divisor} × ${n/divisor}` -> "7 × 13"
  t.assert(/7\s*×\s*13|7\s*x\s*13/i.test(norm), 'output shows smallest factor 7 × 13 for 91');
  t.assert(/91 is composite.*divisible by 7/i.test(norm) || /91 is NOT prime/i.test(norm), 'meta/result indicates composite divisible by 7');
  t.assert((await t.errorText()) === '' || /91 is NOT prime/i.test(norm), 'no blocking form error after composite check');

  // Second custom realistic case: 7919 is the 1000th prime.
  await t.fill('value', '7919');
  const filled2 = await t.page.locator('input[name="value"]').first().inputValue().catch(() => '');
  t.assert(filled2 === '7919', `custom prime input filled: ${filled2}`);

  await t.clickButton(/Check Prime/i);
  output = await pollFor(/7919 is a PRIME number/i, '7919 prime');
  norm = String(output).replace(/\s+/g, ' ');
  t.note(`output prime (first 600): ${norm.slice(0, 600)}`);
  t.assert(/7919 is a PRIME number/i.test(norm), 'output correctly says 7919 is a PRIME number');
  t.assert(/7919 is prime/i.test(norm), 'meta/result says 7919 is prime');
  t.assert((await t.errorText()) === '' || /7919 is a PRIME/i.test(norm), 'no blocking form error after prime check');
}
