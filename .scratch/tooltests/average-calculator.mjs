export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading=${heading}`);
  t.assert(/average/i.test(heading), `heading mentions average: ${heading}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Numbers/i.test(body0), 'Numbers field label present');
  const computeCount = await t.page.getByRole('button', { name: /Compute Average/i }).count();
  t.assert(computeCount > 0, 'Compute Average button present');

  async function bodyText() {
    // Prefer the workbench output pane, fall back to whole body
    const out = await t.outputText().catch(() => '');
    if (out) return out;
    return t.page.locator('body').innerText().catch(() => '');
  }

  async function pollFor(needles, label, timeoutMs = 30000) {
    const start = Date.now();
    let last = '';
    while (Date.now() - start < timeoutMs) {
      last = await bodyText();
      if (needles.every((n) => last.includes(n))) {
        t.note(`poll ok ${label}: ${last.slice(0, 600)}`);
        return last;
      }
      await t.page.waitForTimeout(500);
    }
    t.note(`poll timeout ${label}: last=${last.slice(0, 600)}`);
    return last;
  }

  // Primary custom case: realistic quiz scores (distinct from sample 14,22,19,31,27,45)
  // 82+91+77+88+94+85+73 = 590, count 7, mean 84.2857, min 73, max 94
  const custom1 = '82, 91, 77, 88, 94, 85, 73';
  await t.fill('input', custom1);
  await t.clickButton(/Compute Average/i);

  const out1 = await pollFor(['84.2857', '590'], 'case1 mean+sum');
  t.assert(out1.includes('84.2857'), `case1 mean 84.2857 in output: ${out1.slice(0, 300)}`);
  t.assert(out1.includes('590'), `case1 sum 590 in output: ${out1.slice(0, 300)}`);
  t.assert(out1.includes('94'), `case1 max 94 in output`);
  t.assert(out1.includes('73'), `case1 min 73 in output`);
  t.assert(out1.includes('7'), `case1 count 7 in output`);
  t.assert(!(await t.errorText()), `no error after case1: ${await t.errorText()}`);

  // Second custom case: space/newline separated, proves recomputation (not placeholder)
  // 10 20 30 40 => count 4, sum 100, mean 25, min 10, max 40
  await t.fill('input', '10 20\n30 40');
  await t.clickButton(/Compute Average/i);

  const out2 = await pollFor(['100', '25'], 'case2 sum+mean');
  // 84.2857 from case1 must be gone / output must reflect new input
  t.assert(out2.includes('100'), `case2 sum 100 in output: ${out2.slice(0, 300)}`);
  t.assert(out2.includes('25'), `case2 mean 25 in output`);
  t.assert(!out2.includes('84.2857'), `case2 old mean replaced`);
  t.assert(!(await t.errorText()), `no error after case2: ${await t.errorText()}`);

  t.note(`final output: ${out2.slice(0, 600)}`);
}
