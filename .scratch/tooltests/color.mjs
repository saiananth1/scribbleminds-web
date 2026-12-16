export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/color/i.test(h), `heading mentions Color: ${h}`);

  const colorCount = await t.page.locator('input[type="color"][name="color"]').count().catch(() => 0);
  t.assert(colorCount > 0, `color picker input[name=color] present (count=${colorCount})`);

  const btnCount = await t.page.getByRole('button', { name: /Color Converter/i }).count().catch(() => 0);
  t.assert(btnCount > 0, `primary Color Converter button present (count=${btnCount})`);

  const bodyText = async () => {
    try { return await t.page.locator('body').innerText(); } catch { return ''; }
  };

  // Primary real use case: brand teal #0f766e (distinct from default #2251ff)
  // Expected: rgb(15, 118, 110), hsl(175, 77%, 26%), CMYK 87%,0%,7%,54%, white 5.47:1, black 3.84:1
  const CUSTOM = '#0f766e';
  let filled = false;
  try {
    await t.fill('color', CUSTOM);
    filled = true;
  } catch (e) {
    t.note(`t.fill(color) failed (${String(e).slice(0, 200)}), falling back to evaluate set + input/change dispatch`);
  }
  // Verify / force value regardless (color inputs may not fire input via fill in all builds)
  const valAfterFill = await t.page.evaluate((v) => {
    const el = document.querySelector('input[type="color"][name="color"]');
    if (!el) return '';
    if ((el.value || '').toLowerCase() !== v.toLowerCase()) {
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return el.value;
  }, CUSTOM).catch(() => '');

  t.note(`fill via t.fill=${filled}, color input value after set: ${valAfterFill}`);
  t.assert(String(valAfterFill).toLowerCase() === CUSTOM, `color input set to custom ${CUSTOM} (got ${valAfterFill})`);

  // Run the way a customer would: click primary action
  try {
    await t.clickButton(/Color Converter/);
  } catch (e) {
    t.note(`clickButton failed (${String(e).slice(0, 200)}), checking if liveRun already produced output`);
  }

  // Poll until output reflects OUR custom input (liveRun auto-runs default #2251ff on mount, so waitSettled can false-positive)
  let out = '';
  let matched = false;
  for (let i = 0; i < 50; i++) {
    out = ((await t.outputText().catch(() => '')) || '') + '\n' + (await bodyText());
    if (/rgb\(\s*15\s*,\s*118\s*,\s*110\s*\)/i.test(out) && /#0f766e/i.test(out)) { matched = true; break; }
    await t.page.waitForTimeout(400);
  }
  t.note(`polled matched=${matched}; output snippet: ${out.replace(/\s+/g, ' ').slice(0, 800)}`);

  t.assert(matched, 'output poll reflected custom #0f766e (not default)');
  t.assert(/#0f766e/i.test(out), 'output contains HEX #0f766e');
  t.assert(/rgb\(\s*15\s*,\s*118\s*,\s*110\s*\)/i.test(out), 'output contains rgb(15, 118, 110)');
  t.assert(/rgba\(\s*15\s*,\s*118\s*,\s*110\s*,\s*1\s*\)/i.test(out), 'output contains rgba(15, 118, 110, 1)');
  t.assert(/hsl\(\s*175\s*,\s*77%\s*,\s*26%\s*\)/i.test(out), 'output contains hsl(175, 77%, 26%)');
  t.assert(/CMYK/i.test(out) && /87%/.test(out) && /54%/.test(out), 'output contains CMYK approx decreasing values 87%..54%');
  t.assert(/On white/i.test(out) && /5\.47:1/.test(out), 'output shows On white contrast 5.47:1');
  t.assert(/On black/i.test(out) && /3\.84:1/.test(out), 'output shows On black contrast 3.84:1');
  t.assert(/--color:\s*#0f766e/i.test(out), 'output CSS snippet contains --color: #0f766e');
  t.assert(!/rgb\(\s*34\s*,\s*81\s*,\s*255\s*\)/.test(out), 'output is not stale default rgb(34, 81, 255) (#2251ff)');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error displayed${err ? `: ${err}` : ''}`);

  await t.screenshot().catch(() => {});
}
