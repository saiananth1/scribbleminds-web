export default async function run(t) {
  await t.goto();
  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(heading && /temperature converter/i.test(heading), `heading is Temperature Converter: ${heading}`);

  // Controls: value number input, from select (C/F/K), Convert Temperature button
  const hasValue = await t.page.locator('input[name="value"]').count();
  const hasFrom = await t.page.locator('select[name="from"]').count();
  const convertBtn = await t.page.getByRole('button', { name: 'Convert Temperature' }).count();
  t.note(`controls: value=${hasValue} from=${hasFrom} convertBtn=${convertBtn}`);
  t.assert(hasValue > 0, 'value field present');
  t.assert(hasFrom > 0, 'from select present');
  t.assert(convertBtn > 0, 'Convert Temperature button present');

  const fromOptions = hasFrom ? await t.page.locator('select[name="from"] option').allInnerTexts() : [];
  t.note(`from options: ${fromOptions.join('|')}`);
  t.assert(fromOptions.join(' ').includes('Celsius'), 'from select offers Celsius');
  t.assert(fromOptions.join(' ').includes('Fahrenheit'), 'from select offers Fahrenheit');
  t.assert(fromOptions.join(' ').includes('Kelvin'), 'from select offers Kelvin');

  // PRIMARY custom use case (not sample): boiling point of water 100 °C -> 212 °F, 373.15 K
  await t.fill('value', '100');
  await t.fill('from', 'C');
  const setValue = await t.page.locator('input[name="value"]').inputValue().catch(() => '');
  const setFrom = await t.page.locator('select[name="from"]').inputValue().catch(() => '');
  t.note(`inputs set: value=${setValue} from=${setFrom}`);
  t.assert(setValue === '100', `value input set to 100 (got ${setValue})`);
  t.assert(setFrom === 'C', `from set to C (got ${setFrom})`);

  await t.clickButton('Convert Temperature');
  let output1 = '';
  let combined1 = '';
  let found1 = false;
  for (let i = 0; i < 30; i++) {
    await t.page.waitForTimeout(500);
    try { output1 = await t.outputText(); } catch {}
    let body1 = '';
    try { body1 = await t.page.locator('body').innerText(); } catch {}
    combined1 = `${output1}\n${body1}`;
    if (/100\s*°C/.test(combined1) && /212\s*°F/.test(combined1) && /373\.15\s*K/.test(combined1)) { found1 = true; break; }
  }
  t.note(`output1 found=${found1} text=${output1.slice(0, 500)} combinedSnippet=${combined1.slice(0, 800).replace(/\s+/g, ' ')}`);
  t.assert(found1, 'first conversion output appeared after clicking Convert Temperature');
  t.assert(/212/.test(combined1), 'output contains 212 for 100 C -> F');
  t.assert(/373\.15/.test(combined1), 'output contains 373.15 K for 100 C');
  t.assert(/100\s*°C/.test(combined1), 'output contains 100 °C');
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error on first conversion: ${err1}`);

  // Second custom conversion: body temperature 98.6 °F -> 37 °C, 310.15 K
  await t.fill('value', '98.6');
  await t.fill('from', 'F');
  await t.clickButton('Convert Temperature');

  let output2 = '';
  let combined2 = '';
  let found2 = false;
  for (let i = 0; i < 30; i++) {
    await t.page.waitForTimeout(500);
    try { output2 = await t.outputText(); } catch {}
    let b2 = '';
    try { b2 = await t.page.locator('body').innerText(); } catch {}
    combined2 = `${output2}\n${b2}`;
    if (/37\s*°C/.test(combined2) && /98\.6\s*°F/.test(combined2) && /310\.15\s*K/.test(combined2)) { found2 = true; break; }
  }
  t.note(`output2 found=${found2} text=${output2.slice(0, 500)} combinedSnippet=${combined2.slice(0, 800).replace(/\s+/g, ' ')}`);
  t.assert(found2, 'second conversion 98.6 F shows 37 °C · 98.6 °F · 310.15 K');
  t.assert(/310\.15/.test(combined2), 'output contains 310.15 K for 98.6 F');

  // Third custom conversion: absolute zero 0 K -> -273.15 °C, -459.67 °F
  await t.fill('value', '0');
  await t.fill('from', 'K');
  await t.clickButton('Convert Temperature');

  let output3 = '';
  let combined3 = '';
  let found3 = false;
  for (let i = 0; i < 30; i++) {
    await t.page.waitForTimeout(500);
    try { output3 = await t.outputText(); } catch {}
    let b3 = '';
    try { b3 = await t.page.locator('body').innerText(); } catch {}
    combined3 = `${output3}\n${b3}`;
    if (/-273\.15/.test(combined3) && /-459\.67/.test(combined3)) { found3 = true; break; }
  }
  t.note(`output3 found=${found3} text=${output3.slice(0, 500)} combinedSnippet=${combined3.slice(0, 800).replace(/\s+/g, ' ')}`);
  t.assert(found3, 'third conversion 0 K shows -273.15 °C and -459.67 °F');

  const errText = await t.errorText().catch(() => '');
  t.assert(!errText, `no final error shown: ${errText}`);
}
