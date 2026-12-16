import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/CSV Studio/i.test(heading), `heading is CSV Studio: ${heading}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/CSV Studio/i.test(bodyText), 'page body mentions CSV Studio');
  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount >= 1, `at least one textarea present (found ${textareaCount})`);
  const buttonCount = await t.page.getByRole('button', { name: /CSV Studio/i }).count();
  t.assert(buttonCount >= 1, `CSV Studio action button present (found ${buttonCount})`);

  // Custom realistic messy CSV: padded cells + a duplicate row.
  // 4 data rows -> trimmed + de-duplicated to 3 unique data rows.
  const custom = [
    'name , city , score',
    '  ZaraQuinn  ,  Lisbon  ,  77  ',
    'MarcusLee,Denver,88',
    'MarcusLee,Denver,88',
    '  PriyaNair , Mumbai , 91',
  ].join('\n');

  await t.fillFirstTextarea(custom);
  const taVal = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(taVal.includes('ZaraQuinn'), 'custom CSV typed into first textarea');
  t.note(`textarea starts: ${taVal.slice(0, 80).replace(/\n/g, ' | ')}`);

  await t.clickButton(/CSV Studio/i);

  // Poll until output reflects OUR custom input (avoid placeholder false-positive)
  let output = '';
  let err = '';
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    output = await t.outputText().catch(() => '');
    err = await t.errorText().catch(() => '');
    if (err) break;
    if (output.includes('ZaraQuinn') && output.includes('PriyaNair')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output(first 600): ${(output || '').slice(0, 600).replace(/\s+/g, ' ')}`);
  t.note(`error: ${err || ''}`);
  t.assert(!err, `no tool error${err ? `: ${err}` : ''}`);
  t.assert(output.includes('ZaraQuinn'), 'output contains custom name ZaraQuinn');
  t.assert(output.includes('Lisbon'), 'output contains custom city Lisbon');
  t.assert(output.includes('PriyaNair'), 'output contains custom name PriyaNair');
  t.assert(output.includes('Mumbai'), 'output contains custom city Mumbai');
  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body contains Studio clean: ${/Studio clean/i.test(bodyAfter)}, 3 data row: ${/3 data row/i.test(bodyAfter)}`);
  t.assert(/Studio clean/i.test(bodyAfter) || /3 data row/i.test(bodyAfter), 'page meta reports studio clean / 3 data rows');

  // Download cleaned.csv and verify its actual contents semantically
  const clicked = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink: ${clicked}, downloads so far: ${(t.downloads || []).length}`);
  // poll for download object if needed
  for (let i = 0; i < 10 && !(t.downloads && t.downloads.length); i++) {
    await t.page.waitForTimeout(500);
    // retry clicking a download link if present
    if (i === 3) await t.clickDownloadLink().catch(() => false);
  }
  const saved = await t.saveDownloads();
  t.note(`savedDownloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, 'a download was captured');
  t.assert(saved.some((d) => d.bytes > 0), 'download is non-empty');
  t.assert(saved.some((d) => /cleaned\.csv/i.test(d.name || '')), `download named cleaned.csv (got ${saved.map((d) => d.name).join(',')})`);

  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'csv-studio', 'cleaned.csv');
  t.assert(fs.existsSync(dlPath), `cleaned.csv exists at ${dlPath}`);
  if (fs.existsSync(dlPath)) {
    const content = fs.readFileSync(dlPath, 'utf8');
    t.note(`cleaned.csv content: ${content.replace(/\n/g, ' | ')}`);
    const lines = content.trim().split(/\r?\n/);
    t.assert(lines.length === 4, `cleaned.csv has header + 3 deduped rows (got ${lines.length} lines)`);
    t.assert(lines[0] === 'name,city,score', `header trimmed to name,city,score (got "${lines[0]}")`);
    t.assert(content.includes('ZaraQuinn,Lisbon,77'), 'cleaned.csv contains trimmed ZaraQuinn,Lisbon,77');
    t.assert(content.includes('PriyaNair,Mumbai,91'), 'cleaned.csv contains trimmed PriyaNair,Mumbai,91');
    const marcusCount = (content.match(/MarcusLee/g) || []).length;
    t.assert(marcusCount === 1, `duplicate MarcusLee row de-duplicated (count ${marcusCount})`);
    t.assert(content.includes('MarcusLee,Denver,88'), 'cleaned.csv contains MarcusLee,Denver,88');
  }
}
