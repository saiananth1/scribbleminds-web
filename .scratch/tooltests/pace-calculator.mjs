export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /pace/i.test(h), `heading mentions pace: ${h}`);

  // Controls present (distance / minutes numeric fields)
  const controlInfo = await t.page.evaluate(() => {
    const inputs = [...document.querySelectorAll('input')].map((el) => ({
      name: el.getAttribute('name') || '',
      id: el.id || '',
      type: el.getAttribute('type') || '',
      value: el.value,
    }));
    const labels = [...document.querySelectorAll('label')].map((el) => (el.textContent || '').trim());
    const buttons = [...document.querySelectorAll('button')].map((el) => (el.textContent || '').trim()).filter(Boolean);
    return { inputs, labels, buttons };
  });
  t.note(`controls: ${JSON.stringify(controlInfo)}`);
  t.assert(controlInfo.inputs.some((i) => i.name === 'distance' || i.id === 'distance'), 'distance input present');
  t.assert(controlInfo.inputs.some((i) => i.name === 'minutes' || i.id === 'minutes'), 'minutes input present');
  t.assert(controlInfo.labels.some((l) => /distance/i.test(l)), 'Distance label present');
  t.assert(controlInfo.labels.some((l) => /time|minutes/i.test(l)), 'Total time label present');
  t.assert(controlInfo.buttons.some((b) => /calculate pace/i.test(b)), 'Calculate Pace button present');

  // Custom realistic input: 15 km in 78 minutes (distinct from default 10 km / 50 min = 5:00/km, 12.00 km/h)
  // Expected: pace = 78/15 = 5.2 min/km = 5:12/km; speed = 15/(78/60)=11.538 -> 11.54 km/h;
  // 5K = 5.2*5 = 26.0 min; Half Marathon = 5.2*21.0975 = 109.707 -> 109.7 min
  await t.fill('distance', '15');
  await t.fill('minutes', '78');

  const afterFill = await t.page.evaluate(() => {
    const get = (n) => {
      const el = document.querySelector(`input[name="${n}"], input#${n}`);
      return el ? el.value : '';
    };
    return { distance: get('distance'), minutes: get('minutes') };
  });
  t.note(`after fill: ${JSON.stringify(afterFill)}`);
  t.assert(afterFill.distance === '15', `distance field set to 15 (got "${afterFill.distance}")`);
  t.assert(afterFill.minutes === '78', `minutes field set to 78 (got "${afterFill.minutes}")`);

  await t.clickButton(/Calculate Pace/i);

  // Poll specifically for OUR custom expected values (avoid default-output false positive)
  let combined = '';
  let output = '';
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    output = await t.outputText().catch(() => '');
    const body = await t.page.evaluate(() => (document.body?.innerText || '')).catch(() => '');
    combined = `${output}\n${body}`;
    if (combined.includes('5:12') && combined.includes('11.54')) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`outputText: ${output.slice(0, 1000)}`);

  t.assert(combined.includes('5:12'), 'pace per km is 5:12 for 15km/78min');
  t.assert(combined.includes('/km') || combined.includes('Pace per km'), 'output labels pace per km');
  t.assert(combined.includes('11.54'), 'speed is 11.54 km/h for 15km/78min');
  t.assert(combined.includes('km/h'), 'output labels speed km/h');
  t.assert(combined.includes('26.0'), '5K estimate is 26.0 min');
  t.assert(combined.includes('109.7'), 'half marathon estimate is 109.7 min');
  // Guard against stale default: default meta would be 5:00 / 12.00 km/h from 10km/50min.
  // If custom values present, default speed must not be the sole speed shown.
  t.assert(!combined.includes('12.00'), 'default 12.00 km/h not shown as result (custom input took effect)');
}
