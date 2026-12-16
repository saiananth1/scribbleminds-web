export default async function run(t) {
  await t.goto();
  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(heading && /bytes/i.test(heading), `heading is Bytes converter: ${heading}`);
  t.assert(heading && /Bytes\s*&\s*Storage Converter/i.test(heading), `heading matches Bytes & Storage Converter: ${heading}`);

  // Controls present: value input, From select, To select, Convert Bytes button
  const hasValue = await t.page.locator('input[name="value"]').count();
  const hasFrom = await t.page.locator('select[name="from"]').count();
  const hasTo = await t.page.locator('select[name="to"]').count();
  const convertBtn = await t.page.getByRole('button', { name: 'Convert Bytes' }).count();
  t.assert(hasValue > 0, 'value (Size) field present');
  t.assert(hasFrom > 0, 'from select present');
  t.assert(hasTo > 0, 'to select present');
  t.assert(convertBtn > 0, 'Convert Bytes button present');

  const fromOptions = hasFrom ? await t.page.locator('select[name="from"] option').allInnerTexts() : [];
  const toOptions = hasTo ? await t.page.locator('select[name="to"] option').allInnerTexts() : [];
  t.note(`from options: ${fromOptions.join(',')}`);
  t.note(`to options: ${toOptions.join(',')}`);
  const joinedFrom = fromOptions.join(' ');
  const joinedTo = toOptions.join(' ');
  for (const u of ['B', 'KB', 'MB', 'GB', 'TB', 'PB']) {
    t.assert(new RegExp(`\\b${u}\\b`).test(joinedFrom), `from select offers ${u}`);
    t.assert(new RegExp(`\\b${u}\\b`).test(joinedTo), `to select offers ${u}`);
  }

  // PRIMARY real use case (custom, not sample):
  // A customer has a 2.5 GB video file and wants to know its size in MB before uploading it.
  // Binary IEC: 2.5 GB = 2.5 * 1024 = 2,560 MB
  // Equivalents: B = 2,684,354,560 ; KB = 2,621,440 ; MB = 2,560 ; GB = 2.5
  await t.fill('value', '2.5');
  await t.fill('from', 'GB');
  await t.fill('to', 'MB');

  const setValue = await t.page.locator('input[name="value"]').inputValue().catch(() => '');
  const setFrom = await t.page.locator('select[name="from"]').inputValue().catch(() => '');
  const setTo = await t.page.locator('select[name="to"]').inputValue().catch(() => '');
  t.note(`inputs set: value=${setValue} from=${setFrom} to=${setTo}`);
  t.assert(setValue === '2.5', `value input set to 2.5 (got ${setValue})`);
  t.assert(setFrom === 'GB', `from set to GB (got ${setFrom})`);
  t.assert(setTo === 'MB', `to set to MB (got ${setTo})`);

  await t.clickButton('Convert Bytes');

  let output1 = '';
  let combined1 = '';
  let found1 = false;
  for (let i = 0; i < 30; i++) {
    await t.page.waitForTimeout(500);
    try { output1 = await t.outputText(); } catch {}
    let body1 = '';
    try { body1 = await t.page.locator('body').innerText(); } catch {}
    combined1 = `${output1}\n${body1}`;
    if (/2,560\s*MB/.test(combined1)) { found1 = true; break; }
  }
  t.note(`output1 found=${found1} output=${(output1 || '').slice(0, 400)}`);
  t.assert(found1, 'first conversion output appeared after clicking Convert Bytes');
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error on first conversion: ${err1}`);
  t.assert(/2\.5\s*GB\s*=\s*2,560\s*MB/.test(combined1), 'output states 2.5 GB = 2,560 MB');
  t.assert(/2,684,354,560/.test(combined1), 'equivalents table B row is 2,684,354,560');
  t.assert(/2,621,440/.test(combined1), 'equivalents table KB row is 2,621,440');

  // Second custom conversion (reverse direction, like checking a file size in bytes):
  // 536,870,912 B = 0.5 GB exactly (half a gibibyte)
  await t.fill('value', '536870912');
  await t.fill('from', 'B');
  await t.fill('to', 'GB');
  await t.clickButton('Convert Bytes');

  let combined2 = '';
  let found2 = false;
  for (let i = 0; i < 20; i++) {
    await t.page.waitForTimeout(500);
    let out2 = '';
    try { out2 = await t.outputText(); } catch {}
    let b2 = '';
    try { b2 = await t.page.locator('body').innerText(); } catch {}
    combined2 = `${out2}\n${b2}`;
    if (/536,870,912\s*B\s*=\s*0\.5\s*GB/.test(combined2)) { found2 = true; break; }
  }
  t.note(`output2 found=${found2} snippet=${combined2.slice(0, 600).replace(/\s+/g, ' ')}`);
  t.assert(found2, 'second conversion 536,870,912 B = 0.5 GB present in output');

  const errText = await t.errorText().catch(() => '');
  t.assert(!errText, `no final error shown: ${errText}`);
}
