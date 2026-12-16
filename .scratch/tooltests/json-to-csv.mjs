import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  async function getOutput() {
    if (typeof t.outputText === 'function') return await t.outputText();
    return t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    });
  }
  async function pollOutput(needle, timeoutMs = 15000) {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < timeoutMs) {
      out = await getOutput();
      if (out && out.includes(needle)) break;
      await t.page.waitForTimeout(300);
    }
    return out;
  }

  await t.goto();
  const h = await t.heading();
  t.note(`heading=${h}`);
  t.assert(/json\s+to\s+csv/i.test(h || ''), `heading is JSON to CSV: ${h}`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount >= 1, 'JSON array textarea present');
  const convertCount = await t.page.getByRole('button', { name: 'Convert to CSV' }).count();
  t.assert(convertCount >= 1, 'Convert to CSV button present');
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, 'file import input present');
  t.assert(await t.page.getByRole('button', { name: 'Try sample' }).count() >= 1, 'Try sample button present');

  // Primary real use case: OWN realistic JSON (distinct from sample), with a comma
  // in a city (must be quoted) and double-quotes in a product (must be escaped).
  const custom = [
    { product: 'Notebook A5', price: 12.5, city: 'Austin, TX', in_stock: true },
    { product: 'Gel Pen "Pro"', price: 3.75, city: 'Denver', in_stock: false },
    { product: 'Desk Lamp', price: 42, city: 'New York', in_stock: true },
  ];
  const jsonInput = JSON.stringify(custom, null, 2);
  await t.fill('input', jsonInput);
  const filledVal = await t.page.locator('textarea[name="input"]').first().inputValue();
  t.assert(filledVal.includes('Notebook A5') && filledVal.includes('Austin, TX'), 'custom JSON entered into textarea');

  await t.clickButton('Convert to CSV');
  const out = await pollOutput('product,price,city,in_stock');
  t.note(`output=${out.slice(0, 500)}`);
  t.assert(out.includes('product,price,city,in_stock'), 'output header product,price,city,in_stock');
  t.assert(out.includes('Notebook A5,12.5,"Austin, TX",true'), 'output row1 Notebook with quoted comma city');
  t.assert(out.includes('"Gel Pen ""Pro""",3.75,Denver,false'), 'output row2 Gel Pen with escaped quotes');
  t.assert(out.includes('Desk Lamp,42,New York,true'), 'output row3 Desk Lamp');

  const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  t.assert(/Exported 4/.test(meta || ''), `meta says Exported 4 rows: ${meta}`);

  const errVisible = await t.page.evaluate(() => {
    const e = document.querySelector('[data-wb-error]');
    return e && !e.hidden ? (e.textContent || '').trim() : '';
  }).catch(() => '');
  t.assert(!errVisible, `no error shown after conversion: ${errVisible}`);

  // Download verification
  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'Download data.csv link clicked');
  const saved = await t.saveDownloads();
  t.note(`downloads=${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1 && saved[0].bytes > 0, `download non-empty: ${JSON.stringify(saved)}`);
  t.assert(saved[0]?.name === 'data.csv', `download filename is data.csv: ${saved[0]?.name}`);

  let csvContent = '';
  try {
    csvContent = fs.readFileSync(path.join(process.cwd(), '.scratch', 'downloads', 'json-to-csv', 'data.csv'), 'utf8');
  } catch (e) {
    t.assert(false, `read downloaded data.csv failed: ${e}`);
  }
  t.note(`csv=${csvContent}`);
  const csvLines = csvContent.trim().split(/\r?\n/);
  t.assert(csvLines[0] === 'product,price,city,in_stock', `download header correct: ${csvLines[0]}`);
  t.assert(csvContent.includes('Notebook A5,12.5,"Austin, TX",true'), 'download row1 quoted comma city');
  t.assert(csvContent.includes('"Gel Pen ""Pro""",3.75,Denver,false'), 'download row2 escaped quotes');
  t.assert(csvContent.includes('Desk Lamp,42,New York,true'), 'download row3 Desk Lamp');
  t.assert(csvLines.length === 4, `download has header+3 rows: ${csvLines.length}`);

  // Second real path: import the .json fixture file like a customer would.
  await t.upload('input[data-wb-import]', ['data.json']);
  // Import handler sets textarea and schedules a run; also click Convert as a customer would.
  await t.clickButton('Convert to CSV').catch(() => {});
  const out2 = await pollOutput('name,role,score');
  t.note(`output2=${out2.slice(0, 500)}`);
  t.assert(out2.includes('name,role,score'), 'fixture upload header name,role,score');
  t.assert(out2.includes('Alice,Editor,98'), 'fixture upload Alice,Editor,98 row');
  t.assert(out2.includes('Bob,Reviewer,91'), 'fixture upload Bob,Reviewer,91 row');
  const val2 = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(val2.includes('"Alice"') && val2.includes('"Editor"'), 'textarea populated from uploaded data.json');

  if (typeof t.screenshot === 'function') await t.screenshot().catch(() => {});
}
