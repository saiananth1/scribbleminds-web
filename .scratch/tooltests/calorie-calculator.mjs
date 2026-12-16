export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Calorie Calculator/i.test(heading), `heading is Calorie Calculator: ${heading}`);

  const bodyText = await t.page.evaluate(() => document.body.innerText);
  t.note(`body snippet: ${bodyText.slice(0, 500).replace(/\s+/g, ' ')}`);
  t.assert(/Age/i.test(bodyText), 'Age label/control present');
  t.assert(/Weight/i.test(bodyText), 'Weight label/control present');
  t.assert(/Height/i.test(bodyText), 'Height label/control present');
  t.assert(/Calorie Calculator/i.test(bodyText), 'primary action button present');

  // Count expected fields by name attr (harness fill uses name)
  for (const name of ['age', 'sex', 'weight', 'height', 'activity']) {
    const c = await t.page.locator(`input[name="${name}"], select[name="${name}"], textarea[name="${name}"]`).count();
    t.note(`field ${name} count=${c}`);
    t.assert(c >= 1, `field ${name} present (count=${c})`);
  }

  // PRIMARY real use case: OWN realistic custom input (not defaults 30/male/70/175/1.375, not Try sample)
  // Female, 28y, 62kg, 168cm, activity 1.55
  // BMR (Mifflin-St Jeor female) = 10*62 + 6.25*168 -5*28 -161 = 620+1050-140-161 = 1369
  // TDEE = 1369*1.55 = 2121.95 -> 2,122
  // Cutting = 1621.95 -> 1,622 ; Bulking = 2421.95 -> 2,422 ; Protein 30% = 2121.95*0.3/4=159.146 -> 159 g
  const fmt0 = (n) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(n);
  const bmr = 10 * 62 + 6.25 * 168 - 5 * 28 - 161;
  const tdee = bmr * 1.55;
  const cutting = tdee - 500;
  const bulking = tdee + 300;
  const protein = (tdee * 0.3) / 4;
  const expBmr = fmt0(bmr);       // 1,369
  const expTdee = fmt0(tdee);     // 2,122
  const expCut = fmt0(cutting);   // 1,622
  const expBulk = fmt0(bulking);  // 2,422
  const expProtein = `${fmt0(protein)} g`; // 159 g
  t.note(`expected BMR ${expBmr} TDEE ${expTdee} cutting ${expCut} bulking ${expBulk} protein ${expProtein}`);
  t.assert(expBmr === '1,369' && expTdee === '2,122', `sanity expected 1369/2122 got ${expBmr}/${expTdee}`);

  await t.fill('age', '28');
  await t.fill('sex', 'female');
  await t.fill('weight', '62');
  await t.fill('height', '168');
  await t.fill('activity', '1.55');

  // Verify filled values stuck
  const ageVal = await t.page.locator('input[name="age"]').first().inputValue().catch(() => '');
  const weightVal = await t.page.locator('input[name="weight"]').first().inputValue().catch(() => '');
  const heightVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
  const activityVal = await t.page.locator('input[name="activity"]').first().inputValue().catch(() => '');
  const sexVal = await t.page.locator('select[name="sex"]').first().inputValue().catch(() => '');
  t.note(`filled age=${ageVal} sex=${sexVal} weight=${weightVal} height=${heightVal} activity=${activityVal}`);
  t.assert(ageVal === '28', `age filled 28 (got ${ageVal})`);
  t.assert(weightVal === '62', `weight filled 62 (got ${weightVal})`);
  t.assert(heightVal === '168', `height filled 168 (got ${heightVal})`);
  t.assert(activityVal === '1.55', `activity filled 1.55 (got ${activityVal})`);
  t.assert(sexVal === 'female', `sex filled female (got ${sexVal})`);

  // Run the way a customer would: click primary action button
  // Button text per registry: "Calorie Calculator (TDEE)"
  let clicked = false;
  try {
    await t.clickButton(/Calorie Calculator \(TDEE\)/i);
    clicked = true;
  } catch (e) {
    t.note(`primary click via regex failed: ${e.message}, trying alternative`);
    try {
      await t.clickButton(/Calorie Calculator/i);
      clicked = true;
    } catch (e2) {
      t.note(`fallback click failed: ${e2.message}`);
    }
  }
  t.assert(clicked, 'primary Calorie Calculator button clicked');

  // Poll until output reflects OUR custom input (avoid false-positive placeholder/default male output)
  let output = '';
  let meta = '';
  for (let i = 0; i < 50; i++) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    }).catch(() => '');
    meta = await t.page.evaluate(() => {
      const m = document.querySelector('[data-wb-meta]');
      return m ? (m.textContent || '').trim() : '';
    }).catch(() => '');
    // Combined text may be split between meta/output
    const combined = `${meta} ${output}`;
    if (combined.includes(expBmr) && combined.includes(expTdee)) break;
    await t.page.waitForTimeout(300);
  }

  // Also waitSettled for harness state (but do not rely solely on it)
  const settled = await t.waitSettled(8000).catch(() => ({ kind: 'unknown', output: '' }));
  t.note(`settled kind: ${settled.kind}`);
  // Re-read after settled (in case settled triggered render)
  output = await t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    return out ? (out.textContent || '').trim() : '';
  }).catch(() => output);
  meta = await t.page.evaluate(() => {
    const m = document.querySelector('[data-wb-meta]');
    return m ? (m.textContent || '').trim() : '';
  }).catch(() => meta);

  t.note(`meta: ${meta}`);
  t.note(`output: ${output.slice(0, 600)}`);
  const combined = `${meta} ${output}`;

  let err2 = '';
  try { err2 = await t.errorText(); } catch {}
  const errorText = err2;
  t.note(`errorText harness: ${err2}`);
  t.assert(!err2, `no harness error shown (got: ${err2})`);

  t.assert(output.length > 0 || meta.length > 0, 'output/meta non-empty');
  t.assert(combined.includes(expBmr), `output/meta contains expected BMR ${expBmr}`);
  t.assert(combined.includes(expTdee), `output/meta contains expected TDEE ${expTdee}`);
  t.assert(combined.includes(expCut), `output/meta contains expected Cutting ${expCut}`);
  t.assert(combined.includes(expBulk), `output/meta contains expected Bulking ${expBulk}`);
  t.assert(combined.includes(expProtein), `output/meta contains expected Protein ${expProtein}`);
  t.assert(/BMR/i.test(combined), 'output mentions BMR');
  t.assert(/maintenance|TDEE/i.test(combined), 'output mentions TDEE/maintenance');

  // Ensure this is NOT the default male output (BMR 1,649 / TDEE 2,267) masquerading
  // If combined contains both, the poll matched ours; note it.
  t.note(`contains default TDEE 2,267? ${combined.includes('2,267')} default BMR 1,649? ${combined.includes('1,649')}`);

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
}
