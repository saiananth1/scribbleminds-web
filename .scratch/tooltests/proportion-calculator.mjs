export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/ratio|cross-proportion|proportion/i.test(h), `heading mentions ratio/proportion (got "${h}")`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Solve Proportion/i.test(body0) || (await t.page.getByRole('button', { name: /Solve Proportion/i }).count()) > 0, 'Solve Proportion primary button present');
  t.assert((await t.page.getByRole('button', { name: /Solve Proportion/i }).count()) > 0, 'Solve Proportion button count > 0');

  for (const name of ['a', 'b', 'c']) {
    const cnt = await t.page.locator(`input[name="${name}"], textarea[name="${name}"]`).count();
    t.assert(cnt > 0, `input name=${name} present`);
  }

  async function combinedText() {
    let out = '';
    try { out = await t.outputText(); } catch {}
    let meta = '';
    try { meta = (await t.page.locator('[data-wb-meta]').textContent()) || ''; } catch {}
    if (!out && !meta) {
      try { out = await t.page.locator('body').innerText(); } catch {}
    }
    return `${out}\n---META---\n${meta}`;
  }

  async function pollForMeta(expectedMeta, label) {
    const start = Date.now();
    let last = '';
    while (Date.now() - start < 30000) {
      last = await combinedText();
      const norm = last.replace(/\s+/g, ' ');
      if (norm.includes(expectedMeta)) {
        t.note(`poll ok ${label}: ${norm.slice(0, 500)}`);
        return last;
      }
      await t.page.waitForTimeout(400);
    }
    t.note(`poll timeout ${label}: last=${last.replace(/\s+/g, ' ').slice(0, 600)}`);
    return last;
  }

  // PRIMARY real customer case (distinct from defaults 16/9/1920 -> 1080):
  // Recipe scaling: 5 servings uses 3 cups flour (A=5, B=3); how much flour for 20 servings (C=20)?
  // X = B*C/A = 3*20/5 = 12
  await t.fill('a', '5');
  await t.fill('b', '3');
  await t.fill('c', '20');
  const aVal = await t.page.locator('input[name="a"]').inputValue().catch(() => '');
  const bVal = await t.page.locator('input[name="b"]').inputValue().catch(() => '');
  const cVal = await t.page.locator('input[name="c"]').inputValue().catch(() => '');
  t.assert(aVal === '5', `field a filled 5 (got ${aVal})`);
  t.assert(bVal === '3', `field b filled 3 (got ${bVal})`);
  t.assert(cVal === '20', `field c filled 20 (got ${cVal})`);

  await t.clickButton(/Solve Proportion/i);
  await t.page.waitForTimeout(400);

  const out1raw = await pollForMeta('5 : 3 = 20 : 12', 'case1 5:3=20:12');
  const out1 = out1raw.replace(/\s+/g, ' ');
  t.assert(out1.includes('5 : 3 = 20 : 12'), `case1 meta/output "5 : 3 = 20 : 12" present: ${out1.slice(0, 400)}`);
  t.assert(/1080/.test(out1) === false, 'case1 default 1080 replaced by custom result');
  const err1 = await t.errorText();
  t.assert(!err1, `no error after case1 (err="${err1}")`);

  // SECOND custom case with decimal result to prove recomputation, not placeholder:
  // A=8, B=5, C=12 => X = 5*12/8 = 7.5
  await t.fill('a', '8');
  await t.fill('b', '5');
  await t.fill('c', '12');
  await t.clickButton(/Solve Proportion/i);
  await t.page.waitForTimeout(400);

  const out2raw = await pollForMeta('8 : 5 = 12 : 7.5', 'case2 8:5=12:7.5');
  const out2 = out2raw.replace(/\s+/g, ' ');
  t.assert(out2.includes('8 : 5 = 12 : 7.5'), `case2 meta/output "8 : 5 = 12 : 7.5" present: ${out2.slice(0, 400)}`);
  t.assert(!out2.includes('5 : 3 = 20 : 12'), 'case2 old case1 result replaced');
  const err2 = await t.errorText();
  t.assert(!err2, `no error after case2 (err="${err2}")`);

  t.note(`final output: ${out2.slice(0, 600)}`);
}
