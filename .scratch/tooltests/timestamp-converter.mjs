export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/unix timestamp converter/i.test(h), `heading mentions Unix Timestamp Converter: "${h}"`);

  // Verify primary controls are present like a customer sees them
  const inputCount = await t.page.locator('input[name="input"], textarea[name="input"]').count();
  t.assert(inputCount > 0, `timestamp input field present (count=${inputCount})`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/unix seconds\/ms or iso date/i.test(bodyText), 'field label "Unix seconds/ms or ISO date" visible');
  t.assert(/blank = now/i.test(bodyText) || /leave blank for current time/i.test(bodyText), 'blank=now hint visible');

  const btnCount = await t.page.getByRole('button', { name: 'Convert Timestamp' }).count();
  t.assert(btnCount > 0, `primary "Convert Timestamp" button present (count=${btnCount})`);

  const getOutput = async () => {
    const pre = t.page.locator('[data-wb-output] pre').first();
    if (await pre.count()) {
      const txt = await pre.innerText().catch(() => '');
      if (txt && txt.trim()) return txt;
    }
    return (await t.page.locator('[data-wb-output]').first().innerText().catch(() => '')) || '';
  };

  const waitForIncludes = async (needle, ms = 15000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (out.includes(needle)) return out;
      // also bail early on visible error text being captured by harness
      const err = await t.errorText().catch(() => '');
      if (err) return out;
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  // 1) PRIMARY custom use case (NOT Try sample): Unix seconds 1609459200 = 2021-01-01T00:00:00Z
  await t.fill('input', '1609459200');
  await t.page.waitForTimeout(300);
  await t.clickButton('Convert Timestamp');
  let out1 = await waitForIncludes('2021-01-01T00:00:00.000Z', 20000);
  t.note(`output1: ${out1.replace(/\n/g, ' | ')}`);
  t.assert(out1.length > 0, 'output non-empty after converting 1609459200');
  t.assert(out1.includes('2021-01-01T00:00:00.000Z'), 'ISO 8601 correct: 1609459200 -> 2021-01-01T00:00:00.000Z');
  t.assert(out1.includes('1609459200000'), 'Unix milliseconds correct: 1609459200000');
  t.assert(out1.includes('1609459200'), 'Unix seconds round-trips: 1609459200');
  t.assert(out1.includes('Fri, 01 Jan 2021 00:00:00 GMT'), 'UTC string correct: Fri, 01 Jan 2021 00:00:00 GMT');

  // 2) Reverse custom use case: ISO string -> Unix seconds/ms (independent known value)
  // 2024-06-15T08:00:00.000Z == 1718438400 seconds == 1718438400000 ms
  await t.fill('input', '2024-06-15T08:00:00.000Z');
  await t.page.waitForTimeout(300);
  await t.clickButton('Convert Timestamp');
  let out2 = await waitForIncludes('1718438400', 20000);
  t.note(`output2: ${out2.replace(/\n/g, ' | ')}`);
  t.assert(out2.length > 0, 'output non-empty after converting ISO date');
  t.assert(out2.includes('1718438400'), 'ISO -> Unix seconds correct: 2024-06-15T08:00:00.000Z -> 1718438400');
  t.assert(out2.includes('1718438400000'), 'ISO -> Unix milliseconds correct: 1718438400000');
  t.assert(out2.includes('2024-06-15T08:00:00.000Z'), 'ISO output round-trips: 2024-06-15T08:00:00.000Z');
  t.assert(out2.includes('Sat, 15 Jun 2024 08:00:00 GMT'), 'UTC string correct: Sat, 15 Jun 2024 08:00:00 GMT');

  // 3) Milliseconds input path: 1700000000000 ms == 2023-11-14T22:13:20.000Z
  await t.fill('input', '1700000000000');
  await t.page.waitForTimeout(300);
  await t.clickButton('Convert Timestamp');
  let out3 = await waitForIncludes('2023-11-14T22:13:20.000Z', 20000);
  t.note(`output3: ${out3.replace(/\n/g, ' | ')}`);
  t.assert(out3.includes('2023-11-14T22:13:20.000Z'), 'ms input: 1700000000000 -> 2023-11-14T22:13:20.000Z');
  t.assert(out3.includes('1700000000'), 'ms input seconds correct: 1700000000');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);
}
