export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/quadratic equation solver/i.test(heading), `heading is Quadratic Equation Solver: "${heading.trim()}"`);

  const body1 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Coefficient a/.test(body1), 'label Coefficient a visible');
  t.assert(/Coefficient b/.test(body1), 'label Coefficient b visible');
  t.assert(/Coefficient c/.test(body1), 'label Coefficient c visible');
  t.assert(/Solve Equation/.test(body1), 'primary action "Solve Equation" visible on page');
  for (const name of ['a', 'b', 'c']) {
    const count = await t.page.locator(`input[name="${name}"]`).count();
    t.assert(count >= 1, `input[name="${name}"] present`);
  }
  const solveBtn = t.page.getByRole('button', { name: /Solve Equation/i });
  t.assert((await solveBtn.count()) >= 1, 'Solve Equation primary button present');

  async function pollFor(expectedRe, label, timeoutMs = 15000) {
    const deadline = Date.now() + timeoutMs;
    let output = '';
    while (Date.now() < deadline) {
      const out = await t.outputText();
      const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
      const body = await t.page.locator('body').innerText().catch(() => '');
      output = `${out} ${meta || ''}`;
      if (expectedRe.test(output)) return output;
      // fall back to body if workbench renders elsewhere, but prefer output/meta
      if (!out && expectedRe.test(body)) return body;
      await t.page.waitForTimeout(300);
    }
    t.note(`poll timeout for ${label}; last output: ${String(output).slice(0, 500)}`);
    return output;
  }

  // PRIMARY real use case with OWN realistic input (not defaults 1/-3/2, not Try sample):
  // 2x^2 - 7x + 3 = 0  =>  disc = 49 - 24 = 25  =>  x = (7 +/- 5)/4  =>  x1 = 3, x2 = 0.5
  await t.fill('a', '2');
  await t.fill('b', '-7');
  await t.fill('c', '3');
  for (const [name, expected] of [['a', '2'], ['b', '-7'], ['c', '3']]) {
    const v = await t.page.locator(`input[name="${name}"]`).first().inputValue().catch(() => '');
    t.assert(String(v) === expected, `custom input ${name}=${expected} filled (got "${v}")`);
  }

  await t.clickButton(/Solve Equation/i);
  await t.waitSettled(8000).catch(() => {});
  let output = await pollFor(/0\.5/, '2x^2-7x+3 roots');
  let norm = String(output).replace(/\s+/g, ' ').trim();
  t.note(`output for 2,-7,3: ${norm.slice(0, 500)}`);
  t.assert(/0\.5/.test(norm), `output for 2x^2-7x+3 contains root 0.5 (got: ${norm.slice(0, 300)})`);
  t.assert(/= 3(?![\d.])/.test(norm) || norm.includes('x₁ = 3') || /x.{0,3}= 3/.test(norm), `output contains root 3 (got: ${norm.slice(0, 300)})`);
  t.assert(/Two real roots/i.test(norm), `output/meta mentions Two real roots (got: ${norm.slice(0, 300)})`);
  t.assert(/25/.test(norm), `output/meta mentions discriminant 25 (got: ${norm.slice(0, 300)})`);
  let err = await t.errorText();
  t.assert(!err, `no error for 2,-7,3 case (error="${err}")`);

  // SECOND custom case proving recomputation and complex-root branch:
  // x^2 + 2x + 5 = 0  =>  disc = 4 - 20 = -16  =>  x = -1 +/- 2i
  await t.fill('a', '1');
  await t.fill('b', '2');
  await t.fill('c', '5');
  await t.clickButton(/Solve Equation/i);
  await t.waitSettled(8000).catch(() => {});
  output = await pollFor(/2i/, 'x^2+2x+5 complex roots');
  norm = String(output).replace(/\s+/g, ' ').trim();
  t.note(`output for 1,2,5: ${norm.slice(0, 500)}`);
  t.assert(/2i/.test(norm), `output for x^2+2x+5 contains complex root term 2i (got: ${norm.slice(0, 300)})`);
  t.assert(/-1/.test(norm) && /\+/.test(norm), `output contains -1 + ... complex real part (got: ${norm.slice(0, 300)})`);
  t.assert(/Two complex roots/i.test(norm) || /-16/.test(norm), `output/meta mentions Two complex roots or discriminant -16 (got: ${norm.slice(0, 300)})`);
  err = await t.errorText();
  t.assert(!err, `no error for 1,2,5 case (error="${err}")`);
}
