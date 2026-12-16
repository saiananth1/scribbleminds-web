export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(!!h && /color/i.test(h), `heading mentions Color: ${h}`);

  const bodyText = async () => {
    try { return await t.page.locator('body').innerText(); } catch { return ''; }
  };

  const inputCount = await t.page.locator('input[name="input"], textarea[name="input"], input[type="text"]').count().catch(() => 0);
  t.assert(inputCount > 0, `color input field present (count=${inputCount})`);

  const btnCount = await t.page.getByRole('button', { name: /Inspect Color/i }).count().catch(() => 0);
  t.assert(btnCount > 0, `Inspect Color button present (count=${btnCount})`);

  // Primary real use case: custom HEX #ff5733 (not the sample #2251ff)
  // Expected: rgb(255, 87, 51), hsl(11, 100%, 60%), contrast vs white 3.15:1, vs black 6.66:1
  try {
    await t.fill('input', '#ff5733');
  } catch (e) {
    t.note(`fill by name failed (${String(e).slice(0, 200)}), falling back to fillFirstInput`);
    await t.fillFirstInput('#ff5733');
  }
  await t.clickButton(/Inspect Color/);
  await t.page.waitForTimeout(800);
  const settled1 = await t.waitSettled(15000).catch(() => ({ kind: 'error' }));
  t.note(`settled1: ${settled1.kind} ${settled1.error || ''}`);
  await t.page.waitForTimeout(500);
  const out1 = ((await t.outputText().catch(() => '')) || '') + '\n' + (await bodyText());
  t.note(`output1 snippet: ${out1.replace(/\s+/g, ' ').slice(0, 600)}`);
  t.assert(/#FF5733/i.test(out1), 'first conversion output contains #FF5733');
  t.assert(/rgb\(\s*255\s*,\s*87\s*,\s*51\s*\)/i.test(out1), 'first conversion output contains rgb(255, 87, 51)');
  t.assert(/hsl\(\s*11\s*,\s*100%\s*,\s*60%\s*\)/i.test(out1), 'first conversion output contains hsl(11, 100%, 60%)');
  t.assert(/Contrast vs #FFFFFF/i.test(out1) && /3\.15:1/.test(out1), 'first conversion shows contrast vs white 3.15:1');
  t.assert(/Contrast vs #000000/i.test(out1) && /6\.66:1/.test(out1), 'first conversion shows contrast vs black 6.66:1');

  // Second real use case: rgb() input path -> HEX/HSL
  // rgb(26, 115, 232) -> #1A73E8, hsl(214, 82%, 51%)
  try {
    await t.fill('input', 'rgb(26, 115, 232)');
  } catch (e) {
    t.note(`second fill by name failed (${String(e).slice(0, 200)}), falling back`);
    await t.fillFirstInput('rgb(26, 115, 232)');
  }
  await t.clickButton(/Inspect Color/);
  await t.page.waitForTimeout(1000);
  const out2 = ((await t.outputText().catch(() => '')) || '') + '\n' + (await bodyText());
  t.note(`output2 snippet: ${out2.replace(/\s+/g, ' ').slice(0, 600)}`);
  t.assert(/#1A73E8/i.test(out2), 'second conversion (rgb input) output contains #1A73E8');
  t.assert(/rgb\(\s*26\s*,\s*115\s*,\s*232\s*\)/i.test(out2), 'second conversion output contains rgb(26, 115, 232)');
  t.assert(/hsl\(\s*214\s*,\s*82%\s*,\s*51%\s*\)/i.test(out2), 'second conversion output contains hsl(214, 82%, 51%)');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error displayed${err ? `: ${err}` : ''}`);
  await t.screenshot().catch(() => {});
}
