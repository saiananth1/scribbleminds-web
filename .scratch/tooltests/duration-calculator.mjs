export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/Duration Calculator/i.test(h), `heading is Duration Calculator: ${h}`);

  // Controls: start and end fields should exist (by name, falling back to id / nth text input inspection)
  const fieldInfo = await t.page.evaluate(() => {
    const els = [...document.querySelectorAll('input, textarea, select')].map((el) => ({
      tag: el.tagName,
      type: el.getAttribute('type') || '',
      name: el.getAttribute('name') || '',
      id: el.id || '',
      value: ('value' in el ? String(el.value) : '').slice(0, 80),
    }));
    return els.slice(0, 20);
  }).catch(() => []);
  t.note(`fields: ${JSON.stringify(fieldInfo)}`);
  const hasStart = fieldInfo.some((f) => f.name === 'start' || f.id === 'start');
  const hasEnd = fieldInfo.some((f) => f.name === 'end' || f.id === 'end');
  t.assert(hasStart, 'start field present');
  t.assert(hasEnd, 'end field present');

  const btnCount = await t.page.getByRole('button', { name: /Duration Calculator/i }).count().catch(() => 0);
  t.assert(btnCount > 0, `primary action button present (count=${btnCount})`);

  // Custom realistic input (distinct from defaults 2026-01-01T09:00 -> 2026-01-03T17:30)
  // 2026-06-10T08:15:00 -> 2026-06-12T14:45:30 = 2d 6h 30m 30s
  // totals: 196230 seconds, 3270 minutes (floor), 54.51 hours
  const startVal = '2026-06-10T08:15:00';
  const endVal = '2026-06-12T14:45:30';

  // Fill via harness by field name; fall back to id selector via raw page if needed
  try {
    await t.fill('start', startVal);
  } catch (e) {
    t.note(`fill start by name failed: ${e.message}; trying id selector`);
    await t.page.locator('#start').first().fill(startVal);
  }
  try {
    await t.fill('end', endVal);
  } catch (e) {
    t.note(`fill end by name failed: ${e.message}; trying id selector`);
    await t.page.locator('#end').first().fill(endVal);
  }

  // Verify values actually landed in the inputs
  const vals = await t.page.evaluate(() => {
    const get = (k) => {
      const el = document.querySelector(`[name="${k}"], #${k}`);
      return el ? String(el.value || '') : '';
    };
    return { start: get('start'), end: get('end') };
  }).catch(() => ({}));
  t.note(`input values after fill: ${JSON.stringify(vals)}`);
  t.assert(vals.start === startVal, `start value set to ${startVal}`);
  t.assert(vals.end === endVal, `end value set to ${endVal}`);

  // Run the way a customer would: click primary button (may also auto-run on input)
  try {
    await t.clickButton('Duration Calculator');
    t.note('clicked Duration Calculator button');
  } catch (e) {
    t.note(`clickButton failed (may be live-run): ${e.message}`);
  }

  // Poll until output reflects OUR custom input (avoid placeholder/default false-positive)
  let output = '';
  let bodyText = '';
  for (let i = 0; i < 40; i++) {
    output = await t.outputText().catch(() => '');
    bodyText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    const combined = `${output}\n${bodyText}`;
    if (/196,?230/.test(combined) && /54\.51/.test(combined)) break;
    await t.page.waitForTimeout(500);
  }
  const combined = `${output}\n${bodyText}`;
  t.note(`outputText: ${output.slice(0, 1200)}`);

  t.assert(output.length > 0 || bodyText.length > 0, 'output region/body non-empty after run');
  t.assert(/2d\s*6h\s*30m\s*30s/i.test(combined), 'output meta shows 2d 6h 30m 30s');
  t.assert(/196,?230/.test(combined), 'output shows total seconds 196230');
  t.assert(/54\.51/.test(combined), 'output shows total hours 54.51');
  t.assert(/3,?270/.test(combined), 'output shows total minutes 3270');
  // Rows: Days value 2 should appear in output region (not just meta)
  t.assert(/Days/i.test(combined.slice(0, 4000)), 'output contains Days row/metric');

  const err = await t.errorText().catch(() => '');
  t.note(`errorText: ${err || '(none)'}`);
  t.assert(!err || /196,?230/.test(combined), 'no blocking error when custom result present');

  // If a download link exists for this result, capture it; otherwise text output suffices.
  const hasDl = await t.page.evaluate(() => {
    const anchors = [...document.querySelectorAll('a')];
    return anchors.some((a) => /download/i.test(a.textContent || ''));
  }).catch(() => false);
  if (hasDl) {
    const clicked = await t.clickDownloadLink();
    t.note(`download link clicked: ${clicked}`);
    const saved = await t.saveDownloads();
    t.note(`saved downloads: ${JSON.stringify(saved)}`);
    if (saved.length) t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
  } else {
    t.note('no download link (text-output tool) - verified via output text');
  }
}
