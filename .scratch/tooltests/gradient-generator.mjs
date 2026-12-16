export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(!!h && /CSS Gradient Generator/i.test(h), `heading is CSS Gradient Generator: ${h}`);

  const bodyText = async () => {
    try { return await t.page.locator('body').innerText(); } catch { return ''; }
  };
  const body = await bodyText();
  t.assert(/Start color/i.test(body), 'Start color control/label present');
  t.assert(/End color/i.test(body), 'End color control/label present');
  t.assert(/Angle \(deg\)/i.test(body), 'Angle (deg) control/label present');
  t.assert(/Gradient type/i.test(body), 'Gradient type control/label present');

  const colorCount = await t.page.locator('input[type="color"]').count().catch(() => 0);
  t.assert(colorCount >= 2, `at least 2 color inputs present (count=${colorCount})`);
  const angleCount = await t.page.locator('input[name="angle"]').count().catch(() => 0);
  t.assert(angleCount > 0, `angle input present (count=${angleCount})`);
  const kindCount = await t.page.locator('select[name="kind"]').count().catch(() => 0);
  t.assert(kindCount > 0, `kind select present (count=${kindCount})`);
  const btnCount = await t.page.getByRole('button', { name: /Generate Gradient/i }).count().catch(() => 0);
  t.assert(btnCount > 0, `Generate Gradient button present (count=${btnCount})`);

  // Helper: set a color input reliably (Playwright fill may reject type=color in some versions)
  async function setColor(name, value) {
    try {
      await t.fill(name, value);
    } catch (e) {
      t.note(`fill color ${name} failed: ${String(e).slice(0, 200)}`);
    }
    let cur = '';
    try { cur = await t.page.locator(`input[name="${name}"]`).first().inputValue(); } catch {}
    t.note(`color ${name} after fill = ${cur}`);
    if ((cur || '').toLowerCase() !== value.toLowerCase()) {
      await t.page.evaluate(([n, v]) => {
        const el = document.querySelector(`input[name="${n}"]`);
        if (el) {
          el.value = v;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }, [name, value]);
      try { cur = await t.page.locator(`input[name="${name}"]`).first().inputValue(); } catch {}
      t.note(`color ${name} after evaluate = ${cur}`);
    }
    return cur;
  }

  // PRIMARY real use case: custom sunset linear gradient (not defaults #2251ff/#00a9f4/135)
  // start #ff6a00, end #ee0979, angle 45, linear
  // Expected exactly: background: linear-gradient(45deg, #ff6a00, #ee0979);
  const s1 = await setColor('start', '#ff6a00');
  t.assert((s1 || '').toLowerCase() === '#ff6a00', `start color set to #ff6a00 (got ${s1})`);
  const e1 = await setColor('end', '#ee0979');
  t.assert((e1 || '').toLowerCase() === '#ee0979', `end color set to #ee0979 (got ${e1})`);
  try { await t.fill('angle', '45'); } catch (e2) { t.note(`angle fill failed ${String(e2).slice(0,200)}`); }
  try { await t.fill('kind', 'linear'); } catch (e3) { t.note(`kind fill failed ${String(e3).slice(0,200)}`); }

  const angleVal = await t.page.locator('input[name="angle"]').first().inputValue().catch(() => '');
  t.assert(String(angleVal) === '45', `angle set to 45 (got ${angleVal})`);

  await t.clickButton(/Generate Gradient/i);
  await t.page.waitForTimeout(1200);
  await t.waitSettled(15000).catch(() => {});
  await t.page.waitForTimeout(500);

  const out1 = ((await t.outputText().catch(() => '')) || '') + '\n' + (await bodyText());
  t.note(`output snippet: ${out1.replace(/\s+/g, ' ').slice(0, 800)}`);
  t.assert(/background:\s*linear-gradient\(45deg,\s*#ff6a00,\s*#ee0979\)/i.test(out1), 'linear output contains background: linear-gradient(45deg, #ff6a00, #ee0979);');
  t.assert(/#ff6a00/i.test(out1) && /#ee0979/i.test(out1), 'linear output contains both custom colors');

  // SECOND real use case: radial gradient, green to blue
  // Expected: background: radial-gradient(circle, #00c853, #2962ff);
  const s2 = await setColor('start', '#00c853');
  t.assert((s2 || '').toLowerCase() === '#00c853', `second start color set to #00c853 (got ${s2})`);
  const e2v = await setColor('end', '#2962ff');
  t.assert((e2v || '').toLowerCase() === '#2962ff', `second end color set to #2962ff (got ${e2v})`);
  try { await t.fill('kind', 'radial'); } catch (e4) { t.note(`kind radial fill failed ${String(e4).slice(0,200)}`); }
  const kindVal = await t.page.locator('select[name="kind"]').first().inputValue().catch(() => '');
  t.assert(String(kindVal) === 'radial', `kind set to radial (got ${kindVal})`);

  await t.clickButton(/Generate Gradient/i);
  await t.page.waitForTimeout(1200);
  await t.waitSettled(15000).catch(() => {});
  await t.page.waitForTimeout(500);

  const out2 = ((await t.outputText().catch(() => '')) || '') + '\n' + (await bodyText());
  t.note(`output2 snippet: ${out2.replace(/\s+/g, ' ').slice(0, 800)}`);
  t.assert(/background:\s*radial-gradient\(circle,\s*#00c853,\s*#2962ff\)/i.test(out2), 'radial output contains background: radial-gradient(circle, #00c853, #2962ff);');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error displayed${err ? `: ${err}` : ''}`);
  await t.screenshot().catch(() => {});
}
