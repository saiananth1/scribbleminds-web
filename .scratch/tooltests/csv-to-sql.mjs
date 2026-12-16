import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = (await t.heading() || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/CSV to SQL/i.test(h), `heading is CSV to SQL INSERT: "${h}"`);

  // Controls present
  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, 'CSV input textarea (name=input) present');
  const hasTable = await t.page.locator('input[name="tableName"]').count();
  t.assert(hasTable > 0, 'Target table name input (name=tableName) present');
  const genBtn = await t.page.getByRole('button', { name: /Generate SQL/i }).count();
  t.assert(genBtn > 0, 'Generate SQL primary button present');
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'Import CSV file input present');
  const body = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/CSV input/i.test(body), 'label CSV input visible');
  t.assert(/Target table name/i.test(body), 'label Target table name visible');
  t.assert(/Generate SQL/.test(body), 'Generate SQL button text visible');

  const getOutput = async () => {
    const pre = t.page.locator('[data-wb-output] pre').first();
    if (await pre.count()) {
      const txt = await pre.innerText().catch(() => '');
      if (txt && txt.trim()) return txt.trim();
    }
    if (typeof t.outputText === 'function') {
      const txt2 = await t.outputText().catch(() => '');
      if (txt2) return txt2;
    }
    return (await t.page.locator('[data-wb-output]').first().innerText().catch(() => '')) || '';
  };

  const waitForOutput = async (needle, ms = 15000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (out.includes(needle)) return out;
      await t.page.waitForTimeout(500);
    }
    return out;
  };

  const clickGenerate = async () => {
    await t.page.evaluate(() => { document.querySelectorAll('vite-error-overlay').forEach((e) => e.remove()); }).catch(() => {});
    try {
      await t.clickButton(/Generate SQL/i);
    } catch (e) {
      t.note(`normal click failed (${String(e).slice(0, 200)}), retrying force click`);
      await t.page.getByRole('button', { name: /Generate SQL/i }).first().click({ force: true });
    }
  };

  // 1) Upload fixture data.csv: name,city,score,active / "Alice, A.",New York,98,true ...
  await t.uploadFirst(['data.csv']);
  await t.page.waitForTimeout(1000);
  let inputVal = '';
  try { inputVal = await t.page.locator('textarea[name="input"]').first().inputValue(); } catch {}
  t.note(`textarea after upload: ${inputVal.slice(0, 200).replace(/\n/g, ' | ')}`);
  t.assert(inputVal.includes('Alice, A.') && inputVal.includes('Carol'), 'uploaded data.csv populates input textarea (Alice, A. / Carol)');

  await t.fill('tableName', 'people');
  await t.page.waitForTimeout(300);
  const tableVal1 = await t.page.locator('input[name="tableName"]').first().inputValue().catch(() => '');
  t.assert(tableVal1 === 'people', `tableName filled as people (got ${tableVal1})`);

  await clickGenerate();
  let out1 = await waitForOutput('INSERT INTO people', 15000);
  t.note(`output1 (first 500): ${out1.slice(0, 500).replace(/\n/g, ' | ')}`);
  t.assert(out1.length > 0, 'output non-empty after converting uploaded CSV');
  t.assert(out1.includes('INSERT INTO people (name, city, score, active)'), 'uploaded CSV: INSERT INTO people with correct columns');
  t.assert(out1.includes(`('Alice, A.', 'New York', '98', 'true')`), "uploaded CSV: quoted comma row Alice, A. / New York / '98' / 'true' correct");
  t.assert(out1.includes(`('Bob', 'Tokyo', '85', 'false')`), 'uploaded CSV: Bob Tokyo row correct');
  t.assert(out1.includes(`('Carol', 'Berlin', '90', 'true')`), 'uploaded CSV: Carol Berlin row correct');
  const cnt1 = (out1.match(/INSERT INTO people/g) || []).length;
  t.assert(cnt1 === 3, `uploaded CSV: exactly 3 INSERTs (got ${cnt1})`);

  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after uploaded CSV run${err1 ? ': ' + err1 : ''}`);

  // 2) CUSTOM realistic input (not sample): employees with apostrophe name - primary real use case
  const custom = "id,name,city,score\n101,Priya Sharma,Mumbai,94\n102,Maya O'Connor,Seattle,97\n103,Zoe Zhang,Berlin,91";
  await t.fill('input', custom);
  await t.fill('tableName', 'employees');
  await t.page.waitForTimeout(300);
  const inputVal2 = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(inputVal2.includes('Priya Sharma') && inputVal2.includes("Maya O'Connor"), 'custom CSV is in textarea before run');
  const tableVal2 = await t.page.locator('input[name="tableName"]').first().inputValue().catch(() => '');
  t.assert(tableVal2 === 'employees', `tableName filled as employees (got ${tableVal2})`);

  await clickGenerate();
  let out2 = await waitForOutput('INSERT INTO employees', 15000);
  t.note(`output2 (first 500): ${out2.slice(0, 500).replace(/\n/g, ' | ')}`);
  t.assert(out2.length > 0, 'output non-empty after custom CSV');
  t.assert(out2.includes('INSERT INTO employees (id, name, city, score)'), 'custom: INSERT INTO employees with correct columns');
  t.assert(out2.includes(`('101', 'Priya Sharma', 'Mumbai', '94')`), "custom: first row ('101', 'Priya Sharma', 'Mumbai', '94') correct");
  t.assert(out2.includes(`('102', 'Maya O''Connor', 'Seattle', '97')`), "custom: apostrophe escaped as O''Connor second row correct");
  t.assert(out2.includes(`('103', 'Zoe Zhang', 'Berlin', '91')`), 'custom: third row Zoe Zhang Berlin correct');
  const cnt2 = (out2.match(/INSERT INTO employees/g) || []).length;
  t.assert(cnt2 === 3, `custom: exactly 3 INSERT statements (got ${cnt2})`);

  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after custom run${err2 ? ': ' + err2 : ''}`);

  // 3) Download verification (current output = employees.sql)
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink returned: ${clicked}`);
  let saved = [];
  try { saved = await t.saveDownloads(); } catch (e) { t.note(`saveDownloads error: ${e}`); }
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured after Generate SQL');
  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 0), `download(s) non-empty: ${saved.map(d => d.bytes).join(',')}`);
    t.assert(saved.some((d) => /\.sql$/i.test(d.name || '')), `download filename is .sql: ${saved.map(d => d.name).join(',')}`);
    try {
      const dlName = saved[saved.length - 1].name;
      const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'csv-to-sql', dlName);
      if (fs.existsSync(dlPath)) {
        const content = fs.readFileSync(dlPath, 'utf8');
        t.note(`download file content (first 400): ${content.slice(0, 400).replace(/\n/g, ' | ')}`);
        t.assert(content.includes('INSERT INTO employees') && content.includes("'Maya O''Connor'") && content.includes("'Priya Sharma'"), 'downloaded .sql contains custom employees INSERTs with escaped apostrophe');
        t.assert((content.match(/INSERT INTO employees/g) || []).length === 3, 'downloaded .sql has exactly 3 INSERTs');
      } else {
        t.note(`download path not found at ${dlPath}; relying on output assertions`);
      }
    } catch (e) { t.note(`download content check error: ${e}`); }
  }
}
