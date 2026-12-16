export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading=${heading}`);
  t.assert(/modulo/i.test(heading), `heading mentions modulo: ${heading}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Dividend \(A\)/i.test(body0), 'Dividend (A) field label present');
  t.assert(/Divisor \(B\)/i.test(body0), 'Divisor (B) field label present');
  const computeCount = await t.page.getByRole('button', { name: /Compute Modulo/i }).count();
  t.assert(computeCount > 0, 'Compute Modulo button present');

  async function outputText() {
    // Meta line (e.g. "2027 mod 48 = 11") lives in [data-wb-meta], sibling of [data-wb-output]
    const parts = [];
    const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
    if (meta) parts.push(meta.trim());
    const out = await t.outputText().catch(() => '');
    if (out) parts.push(out);
    if (parts.length) return parts.join('\n');
    return t.page.locator('body').innerText().catch(() => '');
  }

  async function pollFor(needles, label, timeoutMs = 30000) {
    const start = Date.now();
    let last = '';
    while (Date.now() - start < timeoutMs) {
      last = await outputText();
      if (needles.every((n) => last.includes(n))) {
        t.note(`poll ok ${label}: ${last.slice(0, 600)}`);
        return last;
      }
      await t.page.waitForTimeout(500);
    }
    t.note(`poll timeout ${label}: last=${last.slice(0, 600)}`);
    return last;
  }

  // Primary custom case (distinct from defaults 173 / 12):
  // 2027 items into boxes of 48: 48*42=2016, remainder 11, quotient 42
  await t.fill('a', '2027');
  await t.fill('b', '48');
  await t.clickButton(/Compute Modulo/i);

  const out1 = await pollFor(['2027 mod 48 = 11'], 'case1 2027 mod 48');
  t.assert(out1.includes('2027 mod 48 = 11'), `case1 meta '2027 mod 48 = 11' in output: ${out1.slice(0, 400)}`);
  t.assert(/Quotient/.test(out1) && out1.includes('42'), `case1 quotient 42 shown: ${out1.slice(0, 400)}`);
  t.assert(/Remainder/.test(out1) && out1.includes('11'), `case1 remainder 11 shown: ${out1.slice(0, 400)}`);
  t.assert(!out1.includes('173 mod 12'), `case1 default output replaced, not stale placeholder`);
  t.assert(!(await t.errorText()), `no error after case1: ${await t.errorText()}`);

  // Second custom case proves recomputation: 100 mod 7 = 2, quotient 14
  await t.fill('a', '100');
  await t.fill('b', '7');
  await t.clickButton(/Compute Modulo/i);

  const out2 = await pollFor(['100 mod 7 = 2'], 'case2 100 mod 7');
  t.assert(out2.includes('100 mod 7 = 2'), `case2 meta '100 mod 7 = 2' in output: ${out2.slice(0, 400)}`);
  t.assert(/Quotient/.test(out2) && out2.includes('14'), `case2 quotient 14 shown: ${out2.slice(0, 400)}`);
  t.assert(!out2.includes('2027 mod 48'), `case2 previous output replaced`);
  t.assert(!(await t.errorText()), `no error after case2: ${await t.errorText()}`);

  t.note(`final output: ${out2.slice(0, 600)}`);
}
