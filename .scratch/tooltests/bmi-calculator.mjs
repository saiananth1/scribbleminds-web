export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/BMI Calculator/i.test(heading), `heading is BMI Calculator: ${heading}`);

  // Verify primary controls exist with expected labels/names
  const bodyText = await t.page.evaluate(() => document.body.innerText);
  t.assert(/Weight \(kg\)/.test(bodyText), 'Weight (kg) label present');
  t.assert(/Height \(cm\)/.test(bodyText), 'Height (cm) label present');
  t.assert(/Calculate BMI/.test(bodyText), 'Calculate BMI button present');

  const weightCount = await t.page.locator('input[name="weight"]').count();
  const heightCount = await t.page.locator('input[name="height"]').count();
  t.assert(weightCount >= 1, `weight input present (count=${weightCount})`);
  t.assert(heightCount >= 1, `height input present (count=${heightCount})`);

  // PRIMARY real use case with OWN realistic custom input (not defaults 70/175, not Try sample)
  // 82 kg, 180 cm -> BMI = 82 / 1.8^2 = 25.3086... => 25.31 (2dp), 25.3 (1dp), Overweight (>=25, <30)
  const expectedBmi2 = (82 / (1.8 * 1.8)).toFixed(2); // 25.31
  const expectedBmi1 = (82 / (1.8 * 1.8)).toFixed(1); // 25.3
  t.note(`expected BMI ${expectedBmi2} (${expectedBmi1}) Overweight for 82kg/180cm`);
  t.assert(expectedBmi2 === '25.31', `sanity expected 25.31 got ${expectedBmi2}`);

  await t.fill('weight', '82');
  await t.fill('height', '180');

  const wVal = await t.page.locator('input[name="weight"]').first().inputValue();
  const hVal = await t.page.locator('input[name="height"]').first().inputValue();
  t.assert(wVal === '82', `weight filled 82 (got ${wVal})`);
  t.assert(hVal === '180', `height filled 180 (got ${hVal})`);

  // Run the way a customer would: click primary action
  await t.clickButton('Calculate BMI');

  // Poll for correct output (live-run debounces; initial default output may appear first)
  let output = '';
  let meta = '';
  for (let i = 0; i < 40; i++) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    });
    meta = await t.page.evaluate(() => {
      const m = document.querySelector('[data-wb-meta]');
      return m ? (m.textContent || '').trim() : '';
    });
    if (output.includes(expectedBmi2) && /Overweight/i.test(output)) break;
    await t.page.waitForTimeout(300);
  }

  t.note(`meta: ${meta}`);
  t.note(`output: ${output.slice(0, 400)}`);

  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'unknown' }));
  t.note(`settled kind: ${settled.kind}`);

  const errorText = await t.page.evaluate(() => {
    const e = document.querySelector('[data-wb-error]');
    return e && !e.hidden ? (e.textContent || '').trim() : '';
  }).catch(() => '');
  t.assert(!errorText, `no error shown (got: ${errorText})`);

  t.assert(output.length > 0, 'output non-empty');
  t.assert(output.includes(expectedBmi2), `output contains expected BMI ${expectedBmi2}`);
  t.assert(/Overweight/i.test(output), 'output category is Overweight');
  // Meta line if present should also match 1dp form
  if (meta) {
    t.assert(meta.includes(expectedBmi1), `meta contains BMI ${expectedBmi1}: ${meta}`);
    t.assert(/Overweight/i.test(meta), `meta category Overweight: ${meta}`);
  } else {
    t.note('meta empty (table output is authoritative)');
  }

  // This tool returns a table, not a download; verify no false download needed.
  // Still exercise saveDownloads to record evidence (should be harmless).
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
}
