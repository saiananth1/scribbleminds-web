export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/contrast checker/i.test(heading), `page heading is Contrast Checker: ${heading}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/foreground/i.test(bodyText), 'foreground control/label present on page');
  t.assert(/background/i.test(bodyText), 'background control/label present on page');
  t.assert(/WCAG/i.test(bodyText), 'page mentions WCAG (description/instructions)');

  const fgLoc = t.page.locator('input[name="foreground"]').first();
  const bgLoc = t.page.locator('input[name="background"]').first();
  t.assert((await fgLoc.count()) > 0, 'foreground color input exists (name=foreground)');
  t.assert((await bgLoc.count()) > 0, 'background color input exists (name=background)');
  const fgType = await fgLoc.evaluate((el) => el.type).catch(() => '');
  const bgType = await bgLoc.evaluate((el) => el.type).catch(() => '');
  t.assert(fgType === 'color', `foreground input type=color (got ${fgType})`);
  t.assert(bgType === 'color', `background input type=color (got ${bgType})`);
  const fgInitial = await fgLoc.inputValue().catch(() => '');
  const bgInitial = await bgLoc.inputValue().catch(() => '');
  t.note(`initial fg=${fgInitial} bg=${bgInitial}`);
  t.assert(fgInitial.toLowerCase() === '#111827', `default foreground is #111827 (got ${fgInitial})`);
  t.assert(bgInitial.toLowerCase() === '#ffffff', `default background is #ffffff (got ${bgInitial})`);

  const runBtnCount = await t.page.getByRole('button', { name: 'Contrast Checker' }).count();
  t.assert(runBtnCount > 0, 'primary action button "Contrast Checker" present');

  async function setColor(name, value) {
    try {
      await t.fill(name, value);
    } catch (e) {
      t.note(`t.fill(${name},${value}) threw, will fallback: ${String(e).slice(0, 200)}`);
    }
    const loc = t.page.locator(`input[name="${name}"]`).first();
    let cur = await loc.inputValue().catch(() => '');
    if (cur.toLowerCase() !== value.toLowerCase()) {
      await loc.evaluate((el, v) => {
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, value);
      cur = await loc.inputValue().catch(() => '');
    }
    t.note(`set ${name}=${value} actual=${cur}`);
    return cur;
  }

  async function combinedOutput() {
    const out = await t.outputText().catch(() => '');
    const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
    return { out: out || '', meta: meta || '', all: `${meta || ''} ${out || ''}` };
  }

  async function pollFor(expected, timeoutMs = 15000) {
    const start = Date.now();
    let last = { out: '', meta: '', all: '' };
    while (Date.now() - start < timeoutMs) {
      last = await combinedOutput();
      if (last.all.includes(expected)) return last;
      const err = await t.errorText().catch(() => '');
      if (err) { t.note(`poll error seen: ${err}`); break; }
      await t.page.waitForTimeout(300);
    }
    return last;
  }

  // PRIMARY CUSTOM CASE: white text (#ffffff) on blue button (#0000ff)
  // WCAG: L(white)=1, L(blue #0000ff)=0.0722 => 1.05/0.1222 = 8.59:1
  // Expected: AA normal Pass (>=4.5), AA large Pass, AAA normal Pass (>=7)
  const fg1 = await setColor('foreground', '#ffffff');
  const bg1 = await setColor('background', '#0000ff');
  t.assert(fg1.toLowerCase() === '#ffffff', `custom foreground set to #ffffff (got ${fg1})`);
  t.assert(bg1.toLowerCase() === '#0000ff', `custom background set to #0000ff (got ${bg1})`);

  await t.clickButton('Contrast Checker');

  // Poll until output reflects OUR custom input (not the default 17.74:1 auto-run)
  let res = await pollFor('8.59:1', 20000);
  t.note(`case1 meta: ${res.meta} | output: ${res.out.slice(0, 600)}`);
  t.assert(res.all.includes('8.59:1'), 'white-on-blue ratio is exactly 8.59:1');
  t.assert(res.all.includes('Contrast 8.59:1'), 'meta line shows Contrast 8.59:1');
  t.assert(/AA normal text:\s*Pass/i.test(res.meta) || /AA normal text/i.test(res.out), 'case1 mentions AA normal text row');
  t.assert(/AA — normal text[\s\S]*Pass/.test(res.out) || /AA normal text:\s*Pass/i.test(res.meta), 'case1 AA normal text = Pass (8.59 >= 4.5)');
  t.assert(/AAA — normal text[\s\S]*Pass/.test(res.out), 'case1 AAA normal text = Pass (8.59 >= 7)');
  t.assert(/AA — large text[\s\S]*Pass/.test(res.out), 'case1 AA large text = Pass');

  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no error after case1 (err=${err1 || 'none'})`);

  // SECOND CUSTOM CASE proves output updates (not stale default/placeholder):
  // red (#ff0000) on white (#ffffff) = 1.05 / (0.2126+0.05) = 4.00:1
  // Expected: AA normal Fail (<4.5), AA large Pass (>=3), AAA normal Fail (<7)
  const fg2 = await setColor('foreground', '#ff0000');
  const bg2 = await setColor('background', '#ffffff');
  t.assert(fg2.toLowerCase() === '#ff0000', `second foreground set to #ff0000 (got ${fg2})`);
  t.assert(bg2.toLowerCase() === '#ffffff', `second background set to #ffffff (got ${bg2})`);

  await t.clickButton('Contrast Checker');

  res = await pollFor('4.00:1', 20000);
  t.note(`case2 meta: ${res.meta} | output: ${res.out.slice(0, 600)}`);
  // Ensure we are not seeing the old 8.59 result: meta must now be 4.00, and AA normal Fail
  t.assert(res.all.includes('4.00:1'), 'red-on-white ratio is exactly 4.00:1 (output updated)');
  t.assert(res.meta.includes('4.00:1'), 'case2 meta shows 4.00:1');
  t.assert(/AA normal text:\s*Fail/i.test(res.meta), 'case2 AA normal text = Fail (4.00 < 4.5)');
  t.assert(/AA large text:\s*Pass/i.test(res.meta), 'case2 AA large text = Pass (4.00 >= 3)');
  t.assert(/AA — normal text[\s\S]*Fail/.test(res.out), 'case2 table AA normal = Fail');
  t.assert(/AAA — normal text[\s\S]*Fail/.test(res.out), 'case2 table AAA normal = Fail (4.00 < 7)');
  t.assert(!res.meta.includes('8.59'), 'case2 meta no longer shows stale 8.59:1');

  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no error after case2 (err=${err2 || 'none'})`);

  await t.screenshot().catch(() => {});
}
