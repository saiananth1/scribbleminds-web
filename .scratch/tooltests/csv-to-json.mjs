import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading() || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/CSV.*JSON/i.test(h), `heading mentions CSV to JSON: "${h}"`);

  const body = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Convert to JSON/.test(body), 'Convert to JSON primary button present');
  t.assert(/CSV \/ TSV input|Import \.csv/i.test(body), 'CSV input / import controls present');
  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, 'textarea[name=input] present');

  const getOutput = async () => {
    // Prefer the <pre> inside output (pure JSON), fall back to whole output region, then harness helper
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

  // 1) PRIMARY: upload fixture data.csv (name,city,score,active / Alice, A. ... Carol,Berlin)
  await t.uploadFirst(['data.csv']);
  await t.page.waitForTimeout(1000);
  let inputVal = '';
  try { inputVal = await t.page.locator('textarea[name="input"]').first().inputValue(); } catch {}
  t.note(`textarea after upload: ${inputVal.slice(0, 160).replace(/\n/g, ' | ')}`);
  t.assert(inputVal.includes('Alice') && inputVal.includes('Carol'), 'uploaded data.csv populates input textarea (Alice/Carol)');

  await t.clickButton('Convert to JSON');
  let out1 = await waitForOutput('Carol', 15000);
  t.note(`output1 (first 300): ${out1.slice(0, 300).replace(/\n/g, ' | ')}`);
  t.assert(out1.length > 0, 'output non-empty after converting uploaded CSV');
  t.assert(out1.includes('Alice, A.'), 'uploaded CSV: quoted "Alice, A." preserved in JSON');
  t.assert(out1.includes('New York') && out1.includes('Tokyo') && out1.includes('Berlin'), 'uploaded CSV: cities New York/Tokyo/Berlin present');
  t.assert(/"score":\s*98/.test(out1), 'uploaded CSV: score 98 typed as number (not string)');
  t.assert(/"active":\s*true/.test(out1) && /"active":\s*false/.test(out1), 'uploaded CSV: active typed as boolean true/false');
  // Valid JSON check on <pre> content
  let parsed1 = null;
  try { parsed1 = JSON.parse(out1); } catch (e) { t.note(`output1 not pure JSON parse: ${String(e).slice(0,120)}`); }
  t.assert(Array.isArray(parsed1) && parsed1.length === 3 && parsed1[0].name === 'Alice, A.' && parsed1[2].city === 'Berlin' && parsed1[1].score === 85, 'uploaded CSV: output is valid JSON array of 3 objects with correct values');

  // 2) CUSTOM realistic input (not sample): product inventory with quoted comma, decimals, booleans, SKUs with leading-like codes
  const custom = 'product,price,in_stock,sku\n"Widget, Pro",19.99,true,WD-001\nGadget,5,false,GD-002\nDesk Lamp,42.5,true,DL-003';
  await t.fill('input', custom);
  await t.page.waitForTimeout(300);
  await t.clickButton('Convert to JSON');
  let out2 = await waitForOutput('Widget, Pro', 15000);
  t.note(`output2 (first 300): ${out2.slice(0, 300).replace(/\n/g, ' | ')}`);
  t.assert(out2.includes('Widget, Pro'), 'custom CSV: "Widget, Pro" quoted comma value preserved');
  t.assert(/"price":\s*19\.99/.test(out2), 'custom CSV: price 19.99 typed as number');
  t.assert(out2.includes('WD-001') && out2.includes('GD-002') && out2.includes('DL-003'), 'custom CSV: SKUs WD-001/GD-002/DL-003 present');
  t.assert(/"in_stock":\s*false/.test(out2), 'custom CSV: in_stock false boolean present');
  let parsed2 = null;
  try { parsed2 = JSON.parse(out2); } catch (e) { t.note(`output2 not pure JSON parse: ${String(e).slice(0,120)} full=${out2.slice(0,200)}`); }
  t.assert(Array.isArray(parsed2) && parsed2.length === 3 && parsed2[0].product === 'Widget, Pro' && parsed2[0].price === 19.99 && parsed2[1].in_stock === false && parsed2[2].product === 'Desk Lamp' && parsed2[2].price === 42.5, 'custom CSV: valid JSON array of 3 objects with correct typed values');

  const err = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);

  // 3) Download verification
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink returned: ${clicked}`);
  let saved = [];
  try { saved = await t.saveDownloads(); } catch (e) { t.note(`saveDownloads error: ${e}`); }
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured after Convert');
  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 0), `download(s) non-empty: ${saved.map(d=>d.bytes).join(',')}`);
    t.assert(saved.some((d) => /json/i.test(d.name || '')), `download filename is JSON: ${saved.map(d=>d.name).join(',')}`);
    // Verify downloaded file content semantically if readable on disk
    try {
      const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'csv-to-json', saved[saved.length - 1].name);
      if (fs.existsSync(dlPath)) {
        const content = fs.readFileSync(dlPath, 'utf8');
        t.note(`download file content (first 200): ${content.slice(0,200).replace(/\n/g,' | ')}`);
        let dlParsed = null;
        try { dlParsed = JSON.parse(content); } catch {}
        t.assert(Array.isArray(dlParsed) && dlParsed.length === 3 && dlParsed[0].product === 'Widget, Pro', 'downloaded data.json contains custom converted records');
      } else {
        t.note(`download path not found at ${dlPath}; relying on output assertions`);
      }
    } catch (e) { t.note(`download content check error: ${e}`); }
  }
}
