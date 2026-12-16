export default async function run(t) {
  await t.goto();
  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(heading && /length\s*&?\s*unit converter/i.test(heading), `heading is Length & Unit Converter: ${heading}`);

  // Controls present: value input, From select, To select, Convert Units button
  const hasValue = await t.page.locator('input[name="value"]').count();
  const hasFrom = await t.page.locator('select[name="from"]').count();
  const hasTo = await t.page.locator('select[name="to"]').count();
  const convertBtn = await t.page.getByRole('button', { name: 'Convert Units' }).count();
  t.assert(hasValue > 0, 'value field present');
  t.assert(hasFrom > 0, 'from select present');
  t.assert(hasTo > 0, 'to select present');
  t.assert(convertBtn > 0, 'Convert Units button present');

  const fromOptions = hasFrom ? await t.page.locator('select[name="from"] option').allInnerTexts() : [];
  const toOptions = hasTo ? await t.page.locator('select[name="to"] option').allInnerTexts() : [];
  t.note(`from options: ${fromOptions.join(',')}`);
  t.assert(fromOptions.join(' ').includes('km') && fromOptions.join(' ').includes('mi'), 'from select offers km and mi');
  t.assert(toOptions.join(' ').includes('km') && toOptions.join(' ').includes('mi'), 'to select offers km and mi');

  // PRIMARY real use case (custom, not sample): 10 km -> miles (a 10K run distance)
  // Expected: 10 km = 10000 m / 1609.344 = 6.2137119... mi -> formatted 6.213712 mi
  await t.fill('value', '10');
  await t.fill('from', 'km');
  await t.fill('to', 'mi');

  const setValue = await t.page.locator('input[name="value"]').inputValue().catch(() => '');
  const setFrom = await t.page.locator('select[name="from"]').inputValue().catch(() => '');
  const setTo = await t.page.locator('select[name="to"]').inputValue().catch(() => '');
  t.note(`inputs set: value=${setValue} from=${setFrom} to=${setTo}`);
  t.assert(setValue === '10', `value input set to 10 (got ${setValue})`);
  t.assert(setFrom === 'km', `from set to km (got ${setFrom})`);
  t.assert(setTo === 'mi', `to set to mi (got ${setTo})`);

  await t.clickButton('Convert Units');
  // waitSettled can return on a pre-existing/default output, so poll for the NEW expected value
  let output1 = '';
  let combined1 = '';
  let found1 = false;
  for (let i = 0; i < 30; i++) {
    await t.page.waitForTimeout(500);
    try { output1 = await t.outputText(); } catch {}
    let body1 = '';
    try { body1 = await t.page.locator('body').innerText(); } catch {}
    combined1 = `${output1}\n${body1}`;
    if (/6\.213712/.test(combined1)) { found1 = true; break; }
  }
  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'polled', output: output1 }));
  t.note(`settled1: found=${found1} output=${(output1 || '').slice(0, 300)}`);
  t.assert(found1, 'first conversion output appeared after clicking Convert Units');
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error on first conversion: ${err1}`);
  t.note(`output1 text: ${output1.slice(0, 500)}`);
  t.assert(/6\.213712/.test(combined1), 'output contains correctly converted 6.213712 mi for 10 km');
  t.assert(/10\s*km\s*=\s*6\.213712\s*mi/.test(combined1) || /6\.213712\s*mi/.test(combined1), 'output states 10 km = 6.213712 mi');
  // Equivalents table: 10 km = 10,000 m
  t.assert(/10,000/.test(combined1), 'equivalents table shows 10,000 for meters');

  // Second custom conversion (re-using tool like a customer): 180 cm -> ft (a person's height)
  // Expected: 180 cm = 1.8 m / 0.3048 = 5.9055118... ft -> 5.905512 ft
  await t.fill('value', '180');
  await t.fill('from', 'cm');
  await t.fill('to', 'ft');
  await t.clickButton('Convert Units');

  let combined2 = '';
  let found2 = false;
  for (let i = 0; i < 20; i++) {
    await t.page.waitForTimeout(500);
    let out2 = '';
    try { out2 = await t.outputText(); } catch {}
    let b2 = '';
    try { b2 = await t.page.locator('body').innerText(); } catch {}
    combined2 = `${out2}\n${b2}`;
    if (/5\.905512/.test(combined2)) { found2 = true; break; }
  }
  t.note(`output2 found=${found2} snippet=${combined2.slice(0, 600).replace(/\s+/g, ' ')}`);
  t.assert(found2, 'second conversion 180 cm = 5.905512 ft present in output');

  const errText = await t.errorText().catch(() => '');
  t.assert(!errText, `no final error shown: ${errText}`);
}
