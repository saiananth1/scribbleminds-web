export default async function run(t) {
  await t.goto();
  await t.waitSettled(3000).catch(() => {});
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/csv/i.test(h), `heading mentions CSV: ${h}`);

  const page = t.page;
  const bodyText = async () => page.evaluate(() => document.body.innerText || '');
  const initial = await bodyText();
  t.assert(/Preview CSV/i.test(initial), 'primary action button Preview CSV visible');
  t.assert(/Import \.csv/i.test(initial) || /CSV \/ TSV content/i.test(initial), 'CSV import / content controls visible');
  t.assert((await page.locator('textarea').count()) >= 1, 'CSV textarea present');
  t.assert((await page.locator('input[type="file"]').count()) >= 1, 'file import input present');

  // PRIMARY custom use case: paste my own realistic sales CSV (not the sample)
  const customCsv = [
    'order_id,customer,city,total',
    '1001,Zelda Fitzgerald,Portland,142.50',
    '1002,Marco Ruiz,Austin,89.99',
    '1003,Priya Nair,Seattle,210.00',
  ].join('\n');

  await t.fillFirstTextarea(customCsv);
  const filledVal = await page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filledVal.includes('Zelda Fitzgerald'), `textarea filled with custom CSV (got: ${filledVal.slice(0, 80)})`);

  await t.clickButton(/Preview CSV/i);
  // Poll for rendered preview
  let textAfterCustom = '';
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(500);
    textAfterCustom = await bodyText();
    if (textAfterCustom.includes('Zelda Fitzgerald') && textAfterCustom.includes('Priya Nair')) break;
  }
  t.note(`after custom preview snippet: ${textAfterCustom.slice(0, 500).replace(/\s+/g, ' ')}`);
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no error after custom preview${err1 ? ': ' + err1 : ''}`);
  t.assert(textAfterCustom.includes('Zelda Fitzgerald'), 'preview contains custom customer Zelda Fitzgerald');
  t.assert(textAfterCustom.includes('Marco Ruiz'), 'preview contains custom customer Marco Ruiz');
  t.assert(textAfterCustom.includes('Priya Nair'), 'preview contains custom customer Priya Nair');
  t.assert(textAfterCustom.includes('Portland') && textAfterCustom.includes('Seattle'), 'preview contains custom cities Portland/Seattle');
  t.assert(textAfterCustom.includes('142.50'), 'preview contains custom total 142.50');
  t.assert(/order_id/.test(textAfterCustom) && /customer/.test(textAfterCustom), 'preview contains header row order_id/customer');

  const tableCount = await page.locator('table').count().catch(() => 0);
  const cellCount = await page.locator('table td, table th').count().catch(() => 0);
  t.note(`tables=${tableCount} cells=${cellCount}`);
  t.assert(tableCount >= 1, 'preview renders a <table>');
  t.assert(cellCount >= 16, `table has >=16 header+data cells (got ${cellCount})`);
  t.assert(/4\s*row/i.test(textAfterCustom) || /3\s*row/i.test(textAfterCustom), 'preview meta mentions row count (3 data / 4 incl header)');
  t.assert(/4\s*column/i.test(textAfterCustom), 'preview meta mentions 4 columns');

  // SECONDARY real use case: import the provided data.csv fixture file
  await t.uploadFirst(['data.csv']);
  await page.waitForTimeout(800);
  const afterUploadVal = await page.locator('textarea').first().inputValue().catch(() => '');
  t.note(`textarea after upload: ${afterUploadVal.slice(0, 120)}`);
  t.assert(afterUploadVal.includes('Carol') || afterUploadVal.length > 0, 'file import filled textarea from data.csv');

  await t.clickButton(/Preview CSV/i);
  let textAfterUpload = '';
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(500);
    textAfterUpload = await bodyText();
    if (textAfterUpload.includes('Carol') && textAfterUpload.includes('Berlin')) break;
  }
  t.note(`after upload preview snippet: ${textAfterUpload.slice(0, 500).replace(/\s+/g, ' ')}`);
  t.assert(textAfterUpload.includes('Carol'), 'uploaded preview contains Carol');
  t.assert(textAfterUpload.includes('Berlin'), 'uploaded preview contains Berlin');
  t.assert(/Tokyo/.test(textAfterUpload) && /Bob/.test(textAfterUpload), 'uploaded preview contains Bob/Tokyo from fixture');
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no error after upload preview${err2 ? ': ' + err2 : ''}`);

  await t.screenshot();
}
