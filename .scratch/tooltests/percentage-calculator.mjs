export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/percentage calculator/i.test(heading), `heading is Percentage Calculator: ${heading}`);

  // Verify primary controls exist as a customer would see them.
  const hasA = await t.page.locator('input[name="a"][data-wb-field]').count();
  const hasB = await t.page.locator('input[name="b"][data-wb-field]').count();
  const hasButton = await t.page.getByRole('button', { name: /calculate %/i }).count();
  const bodyText = await t.page.locator('body').innerText();
  t.assert(hasA === 1, 'Value A input present');
  t.assert(hasB === 1, 'Value B input present');
  t.assert(hasButton >= 1, 'Calculate % primary button present');
  t.assert(/Value A/.test(bodyText) && /Value B/.test(bodyText), 'Value A / Value B labels visible');

  async function readRows() {
    return t.page.evaluate(() => {
      const rows = [...document.querySelectorAll('[data-wb-output] table tr')];
      return rows.map((tr) => [...tr.children].map((c) => (c.textContent || '').trim()));
    });
  }
  async function waitForRow(cellIncludes, timeoutMs = 10000) {
    const start = Date.now();
    let rows = [];
    while (Date.now() - start < timeoutMs) {
      rows = await readRows();
      if (rows.some((r) => r.join(' ').includes(cellIncludes))) return rows;
      await t.page.waitForTimeout(200);
    }
    return rows;
  }

  // Primary realistic custom case (distinct from defaults 25 / 200):
  // e.g. a 15% charge/discount on 240, and 15 as a share of 240.
  // Expected:
  //  15% of 240 = 36
  //  15 is 6.25% of 240
  //  % change from 15 to 240 = 1500%
  await t.fill('a', '15');
  await t.fill('b', '240');
  const valA = await t.page.locator('input[name="a"]').first().inputValue();
  const valB = await t.page.locator('input[name="b"]').first().inputValue();
  t.note(`filled a=${valA} b=${valB}`);
  t.assert(valA === '15', `field A holds custom 15 (got ${valA})`);
  t.assert(valB === '240', `field B holds custom 240 (got ${valB})`);

  await t.clickButton('Calculate %');
  let rows = await waitForRow('15% of 240');
  t.note(`rows after Calculate %: ${JSON.stringify(rows)}`);
  t.assert(rows.length >= 4, `output table has header + 3 rows (got ${rows.length})`);
  t.assert(JSON.stringify(rows[0]) === JSON.stringify(['Calculation', 'Result']), `header row correct: ${JSON.stringify(rows[0])}`);
  t.assert(JSON.stringify(rows[1]) === JSON.stringify(['15% of 240', '36']), `15% of 240 = 36: ${JSON.stringify(rows[1])}`);
  t.assert(JSON.stringify(rows[2]) === JSON.stringify(['15 is what % of 240', '6.25%']), `15 is 6.25% of 240: ${JSON.stringify(rows[2])}`);
  t.assert(JSON.stringify(rows[3]) === JSON.stringify(['% change from 15 to 240', '1,500%']), `% change 15->240 = 1,500%: ${JSON.stringify(rows[3])}`);

  const err1 = await t.errorText();
  t.assert(!err1, `no error after first calc (got: ${err1})`);

  // Second custom case to prove it recalculates (not stale/sample output):
  // 85% of 340 = 289; 85 is 25% of 340; % change 85->340 = 300%
  await t.fill('a', '85');
  await t.fill('b', '340');
  await t.clickButton('Calculate %');
  rows = await waitForRow('85% of 340');
  t.note(`rows after second calc: ${JSON.stringify(rows)}`);
  t.assert(JSON.stringify(rows[1]) === JSON.stringify(['85% of 340', '289']), `85% of 340 = 289: ${JSON.stringify(rows[1])}`);
  t.assert(JSON.stringify(rows[2]) === JSON.stringify(['85 is what % of 340', '25%']), `85 is 25% of 340: ${JSON.stringify(rows[2])}`);
  t.assert(JSON.stringify(rows[3]) === JSON.stringify(['% change from 85 to 340', '300%']), `% change 85->340 = 300%: ${JSON.stringify(rows[3])}`);
  const err2 = await t.errorText();
  t.assert(!err2, `no error after second calc (got: ${err2})`);
}
