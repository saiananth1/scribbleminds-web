export default async function run(t) {
  await t.goto();
  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(heading && /volume\s+converter/i.test(heading), `heading is Volume Converter: ${heading}`);

  // Controls present: value input, From select, To select, Convert Volume button
  const hasValue = await t.page.locator('input[name="value"]').count();
  const hasFrom = await t.page.locator('select[name="from"]').count();
  const hasTo = await t.page.locator('select[name="to"]').count();
  const convertBtn = await t.page.getByRole('button', { name: 'Convert Volume' }).count();
  t.assert(hasValue > 0, 'value field present');
  t.assert(hasFrom > 0, 'from select present');
  t.assert(hasTo > 0, 'to select present');
  t.assert(convertBtn > 0, 'Convert Volume button present');

  const fromOptions = hasFrom ? await t.page.locator('select[name="from"] option').allInnerTexts() : [];
  const toOptions = hasTo ? await t.page.locator('select[name="to"] option').allInnerTexts() : [];
  t.note(`from options: ${fromOptions.join(',')}`);
  t.assert(fromOptions.join(' ').includes('gal') && fromOptions.join(' ').includes('l'), 'from select offers gal and l');
  t.assert(toOptions.join(' ').includes('gal') && toOptions.join(' ').includes('ml'), 'to select offers gal and ml');

  // PRIMARY real use case (custom, not sample): 5 gallons -> liters (a 5-gallon bucket)
  // Expected: 5 * 3.78541 = 18.92705 l
  await t.fill('value', '5');
  await t.fill('from', 'gal');
  await t.fill('to', 'l');

  const setValue = await t.page.locator('input[name="value"]').inputValue().catch(() => '');
  const setFrom = await t.page.locator('select[name="from"]').inputValue().catch(() => '');
  const setTo = await t.page.locator('select[name="to"]').inputValue().catch(() => '');
  t.note(`inputs set: value=${setValue} from=${setFrom} to=${setTo}`);
  t.assert(setValue === '5', `value input set to 5 (got ${setValue})`);
  t.assert(setFrom === 'gal', `from set to gal (got ${setFrom})`);
  t.assert(setTo === 'l', `to set to l (got ${setTo})`);

  await t.clickButton('Convert Volume');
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
    if (/18\.92705/.test(combined1)) { found1 = true; break; }
  }
  t.note(`settled1: found=${found1} output=${(output1 || '').slice(0, 300)}`);
  t.assert(found1, 'first conversion output appeared after clicking Convert Volume');
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error on first conversion: ${err1}`);
  t.note(`output1 text: ${output1.slice(0, 500)}`);
  t.assert(/18\.92705/.test(combined1), 'output contains correctly converted 18.92705 for 5 gal');
  t.assert(/5\s*gal\s*=\s*18\.92705\s*l/.test(combined1), 'output states 5 gal = 18.92705 l');
  // Equivalents table: 5 gal = 18927.05 ml
  t.assert(/18,927\.05/.test(combined1), 'equivalents table shows 18,927.05 for ml');

  // Second custom conversion (re-using tool like a customer): 3 cups -> ml (baking)
  // Expected: 3 * 0.236588 / 0.001 = 709.764 ml
  await t.fill('value', '3');
  await t.fill('from', 'cup');
  await t.fill('to', 'ml');
  await t.clickButton('Convert Volume');

  let combined2 = '';
  let found2 = false;
  for (let i = 0; i < 20; i++) {
    await t.page.waitForTimeout(500);
    let out2 = '';
    try { out2 = await t.outputText(); } catch {}
    let b2 = '';
    try { b2 = await t.page.locator('body').innerText(); } catch {}
    combined2 = `${out2}\n${b2}`;
    if (/709\.764/.test(combined2)) { found2 = true; break; }
  }
  t.note(`output2 found=${found2} snippet=${combined2.slice(0, 600).replace(/\s+/g, ' ')}`);
  t.assert(found2, 'second conversion 3 cup = 709.764 ml present in output');
  t.assert(/3\s*cup\s*=\s*709\.764\s*ml/.test(combined2), 'output states 3 cup = 709.764 ml');

  const errText = await t.errorText().catch(() => '');
  t.assert(!errText, `no final error shown: ${errText}`);
}
