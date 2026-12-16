import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/CSV Formatter/i.test(h), `heading is CSV Formatter: "${h}"`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `textarea[name=input] present (count=${textareaCount})`);

  const delimCount = await t.page.locator('select[name="delimiter"]').count();
  t.assert(delimCount > 0, `select[name=delimiter] present (count=${delimCount})`);

  const delimOptions = delimCount
    ? await t.page.locator('select[name="delimiter"] option').evaluateAll((els) => els.map((e) => e.value)).catch(() => [])
    : [];
  t.note(`delimiter options: ${JSON.stringify(delimOptions)}`);
  t.assert(delimOptions.includes(',') && delimOptions.includes(';') && delimOptions.includes('|'), 'delimiter select offers comma/semicolon/pipe');

  const btnCount = await t.page.getByRole('button', { name: 'CSV Formatter' }).count();
  t.assert(btnCount > 0, `primary "CSV Formatter" button present (count=${btnCount})`);

  const getOutput = async () => {
    const txt = await t.outputText().catch(() => '');
    if (txt && txt.trim()) return txt;
    const pre = t.page.locator('[data-wb-output] pre').first();
    if (await pre.count()) return (await pre.innerText().catch(() => '')) || '';
    return '';
  };

  const waitFor = async (needle, ms = 20000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (out.includes(needle)) return out;
      const err = await t.errorText().catch(() => '');
      if (err) { t.note(`error during wait: ${err}`); break; }
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  // ---- PRIMARY custom use case (NOT sample): messy CSV with padded cells + quoted comma ----
  const custom = ' product , category , price , note \n  Widget A ,  Tools , 12.50 , "Hello, world ZebraProbe" \n  Gadget B , Kitchen , 7.25 , plain note ';

  // Set delimiter to comma first (workbench may live-run on fill)
  try { await t.fill('delimiter', ','); } catch (e) { t.note(`fill delimiter comma failed: ${e.message}`); }
  await t.page.waitForTimeout(300);

  await t.fill('input', custom);
  await t.page.waitForTimeout(300);
  const filledVal = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filledVal.includes('ZebraProbe') && filledVal.includes('Widget A'), 'custom messy CSV entered into textarea');

  // Re-assert delimiter just before clicking (guard against live-run resets)
  try { await t.fill('delimiter', ','); } catch {}
  await t.clickButton('CSV Formatter');

  const expectedComma = [
    'product,category,price,note',
    'Widget A,Tools,12.50,"Hello, world ZebraProbe"',
    'Gadget B,Kitchen,7.25,plain note',
  ];

  let out1 = await waitFor(expectedComma[0], 20000);
  // Poll a bit more until all rows appear (avoid asserting on partial/stale output)
  if (out1.includes(expectedComma[0])) {
    const start = Date.now();
    while (Date.now() - start < 15000) {
      out1 = await getOutput();
      if (expectedComma.every((l) => out1.includes(l))) break;
      await t.page.waitForTimeout(400);
    }
  }
  t.note(`output1: ${out1.slice(0, 800).replace(/\n/g, ' | ')}`);
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after comma format${err1 ? ': ' + err1 : ''}`);
  t.assert(out1.includes(expectedComma[0]), 'comma: header trimmed to product,category,price,note');
  t.assert(out1.includes(expectedComma[1]), 'comma: Widget A row trimmed, quoted comma cell re-quoted correctly');
  t.assert(out1.includes(expectedComma[2]), 'comma: Gadget B row trimmed correctly');
  t.assert(!out1.includes(' product ,'), 'comma: padded header cells were trimmed (no " product ,")');
  t.assert(!out1.includes('Widget A ,'), 'comma: padded data cells trimmed (no "Widget A ,")');

  // ---- SECOND custom action: switch delimiter to semicolon ----
  try { await t.fill('delimiter', ';'); } catch (e) { t.note(`fill delimiter ; failed: ${e.message}`); }
  await t.page.waitForTimeout(300);
  const delimVal = await t.page.locator('select[name="delimiter"]').first().inputValue().catch(() => '');
  t.note(`delimiter value after set: ${JSON.stringify(delimVal)}`);
  t.assert(delimVal === ';', `delimiter set to semicolon (got "${delimVal}")`);

  await t.clickButton('CSV Formatter');
  const expectedSemiHeader = 'product;category;price;note';
  const expectedSemiRow1 = 'Widget A;Tools;12.50;Hello, world ZebraProbe';
  const expectedSemiRow2 = 'Gadget B;Kitchen;7.25;plain note';

  let out2 = await waitFor(expectedSemiHeader, 20000);
  if (out2.includes(expectedSemiHeader)) {
    const start = Date.now();
    while (Date.now() - start < 15000) {
      out2 = await getOutput();
      if (out2.includes(expectedSemiRow1) && out2.includes(expectedSemiRow2)) break;
      await t.page.waitForTimeout(400);
    }
  }
  t.note(`output2: ${out2.slice(0, 800).replace(/\n/g, ' | ')}`);
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after semicolon format${err2 ? ': ' + err2 : ''}`);
  t.assert(out2.includes(expectedSemiHeader), 'semicolon: header joined with ; delimiter');
  t.assert(out2.includes(expectedSemiRow1), 'semicolon: Widget A row joined with ;, comma cell now unquoted');
  t.assert(out2.includes(expectedSemiRow2), 'semicolon: Gadget B row joined with ; correctly');

  // ---- Download verification (offered-if-present; output text is primary check) ----
  let clicked = false;
  try { clicked = await t.clickDownloadLink(); } catch (e) { t.note(`clickDownloadLink error: ${String(e).slice(0, 200)}`); }
  t.note(`download link clicked: ${clicked}`);
  if (clicked) {
    await t.page.waitForTimeout(600);
    const saved = await t.saveDownloads().catch(() => []);
    t.note(`downloads: ${JSON.stringify(saved)}`);
    t.assert(saved.length > 0 && saved.every((d) => d.bytes > 0), `download captured and non-empty: ${JSON.stringify(saved)}`);
    if (saved.length) {
      const name = saved[saved.length - 1].name;
      const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'csv-formatter', name);
      if (fs.existsSync(dlPath)) {
        const content = fs.readFileSync(dlPath, 'utf8');
        t.note(`download content: ${content.slice(0, 400).replace(/\n/g, ' | ')}`);
        t.assert(content.includes(expectedSemiHeader) || content.includes(expectedComma[0]), 'downloaded file contains correctly formatted custom CSV header');
        t.assert(content.includes('ZebraProbe'), 'downloaded file contains custom ZebraProbe cell');
      } else {
        t.note(`download path not found: ${dlPath}; relying on output assertions`);
      }
    }
  } else {
    t.note('no download link offered; verified via output text');
  }
}
