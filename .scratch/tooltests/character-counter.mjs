export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/character counter/i.test(h), `heading mentions Character Counter: ${h.trim()}`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `Text to measure textarea present (count=${textareaCount})`);

  const btnCount = await t.page.getByRole('button', { name: 'Count Characters' }).count();
  t.assert(btnCount > 0, `primary "Count Characters" button present (count=${btnCount})`);

  const bodyBefore = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/text to measure/i.test(bodyBefore), 'visible "Text to measure" label present');

  // Realistic custom input with unicode so char count != byte count (customer checking a product blurb length)
  const custom = 'ScribbleMinds café notes: launch 🚀 costs £42 — ready by Saturday!';
  const expectedLen = custom.length;
  const expectedNoSpaces = custom.replace(/\s/g, '').length;
  const expectedBytes = new TextEncoder().encode(custom).byteLength;
  t.note(`custom len=${expectedLen} noSpaces=${expectedNoSpaces} bytes=${expectedBytes} text=${custom}`);
  t.assert(expectedBytes !== expectedLen, 'fixture sanity: UTF-8 bytes differ from char count (unicode present)');
  t.assert(expectedNoSpaces < expectedLen, 'fixture sanity: no-whitespace count differs from total');

  await t.fill('input', custom);
  const filled = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filled === custom, 'textarea accepted custom realistic text');

  await t.clickButton('Count Characters');

  // Poll until output reflects OUR custom input (waitSettled false-positives on placeholder)
  let found = false;
  let lastBody = '';
  let lastRows = [];
  for (let i = 0; i < 40 && !found; i++) {
    await t.page.waitForTimeout(500);
    lastBody = await t.page.locator('body').innerText().catch(() => '');
    lastRows = await t.page.evaluate(() => {
      const trs = [...document.querySelectorAll('[data-wb-output] table tr')];
      return trs.map((tr) => [...tr.querySelectorAll('th,td')].map((c) => (c.textContent || '').trim()));
    }).catch(() => []);
    const totalRow = lastRows.find((r) => r[0] && /characters \(total\)/i.test(r[0]));
    if (totalRow && totalRow[1] === String(expectedLen)) found = true;
    const err = await t.errorText().catch(() => '');
    if (err) break;
  }
  t.note(`rows: ${JSON.stringify(lastRows)}`);
  t.note(`body excerpt: ${(lastBody || '').slice(0, 1200)}`);
  t.assert(found, `tool produced output reflecting custom input (Characters total=${expectedLen})`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);

  const out = (await t.outputText().catch(() => '')) || '';
  t.note(`output[0:600]: ${out.slice(0, 600)}`);
  t.assert(out.length > 0, 'output panel is non-empty');

  const rowVal = (label, rows) => {
    const r = (rows || lastRows).find((x) => x[0] && x[0].toLowerCase().includes(label.toLowerCase()));
    return r ? (r[1] || '') : null;
  };
  t.assert(rowVal('Characters (total)') === String(expectedLen), `Characters (total) = ${expectedLen} (got ${rowVal('Characters (total)')})`);
  t.assert(rowVal('Characters (no whitespace)') === String(expectedNoSpaces), `Characters (no whitespace) = ${expectedNoSpaces} (got ${rowVal('Characters (no whitespace)')})`);
  t.assert(rowVal('Bytes (UTF-8)') === String(expectedBytes), `Bytes (UTF-8) = ${expectedBytes} (got ${rowVal('Bytes (UTF-8)')})`);

  // Meta line on page (customer-visible summary)
  t.assert(lastBody.includes(`${expectedLen} characters`) && lastBody.includes(`${expectedNoSpaces} without spaces`), `meta shows "${expectedLen} characters (${expectedNoSpaces} without spaces)"`);

  // Second custom pass: proves counts update dynamically, not sample/static residue
  const custom2 = 'Hello brave new world.';
  const len2 = custom2.length; // 22
  const noSpaces2 = custom2.replace(/\s/g, '').length; // 18
  const bytes2 = new TextEncoder().encode(custom2).byteLength; // 22 ascii
  await t.fill('input', custom2);
  await t.clickButton('Count Characters');
  let updated = false;
  let rows2 = [];
  for (let i = 0; i < 30 && !updated; i++) {
    await t.page.waitForTimeout(400);
    rows2 = await t.page.evaluate(() => {
      const trs = [...document.querySelectorAll('[data-wb-output] table tr')];
      return trs.map((tr) => [...tr.querySelectorAll('th,td')].map((c) => (c.textContent || '').trim()));
    }).catch(() => []);
    const totalRow = rows2.find((r) => r[0] && /characters \(total\)/i.test(r[0]));
    if (totalRow && totalRow[1] === String(len2)) updated = true;
  }
  t.note(`rows2: ${JSON.stringify(rows2)}`);
  t.assert(updated, `second count updates Characters (total) to ${len2} for custom2`);
  if (updated) {
    t.assert(rowVal('Characters (no whitespace)', rows2) === String(noSpaces2), `custom2 no-whitespace = ${noSpaces2} (got ${rowVal('Characters (no whitespace)', rows2)})`);
    t.assert(rowVal('Bytes (UTF-8)', rows2) === String(bytes2), `custom2 bytes = ${bytes2} (got ${rowVal('Bytes (UTF-8)', rows2)})`);
  }
}
