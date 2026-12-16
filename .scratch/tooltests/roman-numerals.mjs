export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.assert(/roman numeral converter/i.test(heading), `heading is Roman Numeral Converter: "${heading.trim()}"`);
  t.note(`heading: ${heading.trim()}`);

  // Controls present: text input named "input" + primary Convert button
  const inputCount = await t.page.locator('[name="input"][data-wb-field], textarea[name="input"], input[name="input"]').count();
  const btnCount = await t.page.getByRole('button', { name: 'Convert Numerals' }).count();
  t.assert(inputCount >= 1, `input field present (count=${inputCount})`);
  t.assert(btnCount >= 1, `Convert Numerals button present (count=${btnCount})`);

  async function combinedText() {
    const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
    const output = await t.outputText().catch(() => '');
    // Fallback to body text if harness output selector differs
    const body = output ? '' : await t.page.locator('body').textContent().catch(() => '');
    return { meta: meta || '', output: output || '', combined: `${meta || ''} ${output || ''} ${body || ''}` };
  }

  async function pollFor(needle, ms = 8000) {
    const start = Date.now();
    let cur = await combinedText();
    while (Date.now() - start < ms) {
      cur = await combinedText();
      if (cur.combined.includes(needle) || cur.output.trim() === needle) break;
      await t.page.waitForTimeout(300);
    }
    return cur;
  }

  // PRIMARY real use case with OWN realistic input (not sample/default 2026):
  // 1984 (a common year example) -> MCMLXXXIV (1000=M, 900=CM, 80=LXXX, 4=IV)
  const expectedRoman = 'MCMLXXXIV';
  await t.fill('input', '1984');
  const inputVal = await t.page.locator('[name="input"]').first().inputValue().catch(() => '');
  t.assert(inputVal === '1984', `input field set to 1984 (got "${inputVal}")`);

  await t.clickButton('Convert Numerals');
  let cur = await pollFor(expectedRoman, 10000);
  t.note(`after 1984: meta="${(cur.meta || '').trim()}" output="${(cur.output || '').trim().slice(0, 500)}"`);
  const err1 = await t.errorText();
  t.assert(!err1, `no error after 1984 conversion${err1 ? `: ${err1}` : ''}`);
  t.assert(cur.output.trim() === expectedRoman || cur.combined.includes(expectedRoman),
    `output contains correctly converted MCMLXXXIV for 1984`);
  t.assert(cur.combined.includes('1984'), `meta/output mentions source 1984`);

  // Reverse direction (primary use case the other way): MCMLXXXIV -> 1984
  await t.fill('input', 'MCMLXXXIV');
  const inputVal2 = await t.page.locator('[name="input"]').first().inputValue().catch(() => '');
  t.assert(inputVal2 === 'MCMLXXXIV', `input field set to MCMLXXXIV (got "${inputVal2}")`);
  await t.clickButton('Convert Numerals');
  // Poll specifically for the NEW reverse meta (MCMLXXXIV -> 1984), not stale 1984 text
  {
    const start = Date.now();
    cur = await combinedText();
    while (Date.now() - start < 10000) {
      cur = await combinedText();
      if (/MCMLXXXIV\s*(→|->)\s*1984/.test(cur.meta) && cur.output.trim() === '1984') break;
      await t.page.waitForTimeout(300);
    }
  }
  t.note(`after MCMLXXXIV: meta="${(cur.meta || '').trim()}" output="${(cur.output || '').trim().slice(0, 500)}"`);
  const err2 = await t.errorText();
  t.assert(!err2, `no error after MCMLXXXIV conversion${err2 ? `: ${err2}` : ''}`);
  t.assert(cur.output.trim() === '1984' && /MCMLXXXIV\s*(→|->)\s*1984/.test(cur.meta),
    `output is 1984 and meta is MCMLXXXIV -> 1984`);
  t.assert(cur.combined.includes('MCMLXXXIV'), `meta/output mentions MCMLXXXIV source on reverse conversion`);

  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'unknown' }));
  t.note(`settled kind: ${settled.kind}`);
  t.assert(settled.kind === 'output' || cur.combined.length > 0, 'tool settled with output');
}
