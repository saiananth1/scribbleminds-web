import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading() || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/CSV.*TSV/i.test(h), `heading mentions CSV to TSV: "${h}"`);

  const body = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Convert to TSV/.test(body), 'Convert to TSV primary button present');
  t.assert(/CSV input/.test(body), 'CSV input label present');
  t.assert(/import CSV file/i.test(body), 'import CSV file control present');
  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, 'textarea[name=input] present');
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'file import input present');

  const getOutput = async () => {
    // textContent preserves tabs; innerText may normalize them
    const txt = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-output]');
      return el ? (el.textContent || '') : '';
    }).catch(() => '');
    if (txt && txt.trim()) return txt.trim();
    if (typeof t.outputText === 'function') return (await t.outputText().catch(() => '')) || '';
    return '';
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

  // 1) PRIMARY: upload fixture data.csv
  // name,city,score,active / "Alice, A.",New York,98,true / Bob,Tokyo,85,false / Carol,Berlin,90,true
  await t.uploadFirst(['data.csv']);
  await t.page.waitForTimeout(1000);
  let inputVal = '';
  try { inputVal = await t.page.locator('textarea[name="input"]').first().inputValue(); } catch {}
  t.note(`textarea after upload: ${inputVal.slice(0, 160).replace(/\n/g, ' | ')}`);
  t.assert(inputVal.includes('Alice') && inputVal.includes('Carol'), 'uploaded data.csv populates input textarea (Alice/Carol)');

  await t.clickButton('Convert to TSV');
  let out1 = await waitForOutput('Carol', 15000);
  t.note(`output1 (first 400): ${out1.slice(0, 400).replace(/\t/g, '<TAB>').replace(/\n/g, ' | ')}`);
  t.assert(out1.length > 0, 'output non-empty after converting uploaded CSV');
  t.assert(out1.includes('name\tcity\tscore\tactive'), 'uploaded CSV: header converted to tab-delimited');
  t.assert(out1.includes('Alice, A.\tNew York\t98\ttrue'), 'uploaded CSV: quoted "Alice, A." row tab-delimited correctly');
  t.assert(out1.includes('Bob\tTokyo\t85\tfalse'), 'uploaded CSV: Bob row tab-delimited correctly');
  t.assert(out1.includes('Carol\tBerlin\t90\ttrue'), 'uploaded CSV: Carol row tab-delimited correctly');
  const lines1 = out1.split(/\r?\n/).filter((l) => l.trim());
  t.assert(lines1.length >= 4, `uploaded CSV: at least 4 TSV lines (got ${lines1.length})`);
  if (lines1.length >= 1) {
    t.assert(lines1[0].split('\t').length === 4, `uploaded CSV: header has 4 tab-separated fields (got ${lines1[0].split('\t').length})`);
  }

  // 2) CUSTOM realistic input (not sample): product inventory with quoted comma
  const custom = 'product,price,in_stock,sku\n"Widget, Pro",19.99,true,WD-001\nGadget,5,false,GD-002\nDesk Lamp,42.5,true,DL-003';
  await t.fill('input', custom);
  await t.page.waitForTimeout(300);
  let customIn = '';
  try { customIn = await t.page.locator('textarea[name="input"]').first().inputValue(); } catch {}
  t.assert(customIn.includes('WD-001'), 'custom input filled into textarea (WD-001)');

  await t.clickButton('Convert to TSV');
  let out2 = await waitForOutput('WD-001', 15000);
  t.note(`output2 (first 400): ${out2.slice(0, 400).replace(/\t/g, '<TAB>').replace(/\n/g, ' | ')}`);
  t.assert(out2.includes('product\tprice\tin_stock\tsku'), 'custom CSV: header converted to tab-delimited');
  t.assert(out2.includes('Widget, Pro\t19.99\ttrue\tWD-001'), 'custom CSV: quoted "Widget, Pro" preserved and tab-delimited');
  t.assert(out2.includes('Gadget\t5\tfalse\tGD-002'), 'custom CSV: Gadget row tab-delimited correctly');
  t.assert(out2.includes('Desk Lamp\t42.5\ttrue\tDL-003'), 'custom CSV: Desk Lamp row tab-delimited correctly');
  t.assert(!out2.includes('Carol'), 'custom output replaced previous uploaded output (no stale Carol)');
  const lines2 = out2.split(/\r?\n/).filter((l) => l.trim());
  t.assert(lines2.length === 4 && lines2.every((l) => l.split('\t').length === 4), `custom CSV: all 4 lines have 4 tab fields (lines=${lines2.length}, fields=${lines2.map((l) => l.split('\t').length).join(',')})`);

  // also poll via waitSettled semantics without false positives: ensure settled/error free
  const err = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);

  // 3) Download verification (optional path: output text above is primary semantic check)
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink returned: ${clicked}`);
  let saved = [];
  try { saved = await t.saveDownloads(); } catch (e) { t.note(`saveDownloads error: ${e}`); }
  t.note(`downloads: ${JSON.stringify(saved)}`);
  if (saved.length > 0) {
    t.assert(saved.every((d) => d.bytes > 0), `download(s) non-empty: ${saved.map((d) => d.bytes).join(',')}`);
    t.assert(saved.some((d) => /tsv|txt/i.test(d.name || '')), `download filename is TSV/text: ${saved.map((d) => d.name).join(',')}`);
    try {
      const dlName = saved[saved.length - 1].name;
      const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'csv-to-tsv', dlName);
      if (fs.existsSync(dlPath)) {
        const content = fs.readFileSync(dlPath, 'utf8');
        t.note(`download content (first 300): ${content.slice(0, 300).replace(/\t/g, '<TAB>').replace(/\n/g, ' | ')}`);
        t.assert(content.includes('Widget, Pro\t19.99\ttrue\tWD-001'), 'downloaded TSV contains custom converted Widget row');
        t.assert(content.includes('product\tprice\tin_stock\tsku'), 'downloaded TSV header is tab-delimited');
      } else {
        t.note(`download path not found at ${dlPath}; relying on output assertions`);
      }
    } catch (e) { t.note(`download content check error: ${e}`); }
  } else {
    t.note('no download captured; semantic pass rests on output text assertions above');
    // Output text already verified; do not fabricate a download failure if tool is copy/output only
    t.assert(out2.includes('WD-001'), 'output text verified when no download link produced a file');
  }
}
